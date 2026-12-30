import {
  BadRequestException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import type { DeepPartial, EntityManager } from 'typeorm';
import { Company } from '../companies/entities/company.entity';
import { PaymentMethod } from '../sales/entities/payment-method.enum';
import { SaleStatus } from '../sales/entities/sale-status.enum';
import type { Sale } from '../sales/entities/sale.entity';
import { type CreateSaleOptions, SalesService } from '../sales/sales.service';
import type { CreatePixPaymentDto } from './dto/create-pix-payment.dto';
import { PaymentStatus } from './entities/payment-status.enum';
import { Payment } from './entities/payment.entity';
import { MercadoPagoGateway, type PixOrder } from './mercado-pago.gateway';
import { PixPaymentsService } from './pix-payments.service';

const COMPANY_ID = 'company-a';
const SALE_ID = 'sale-1';

const WAITING: PixOrder = {
  id: 'ORD1',
  paid: false,
  closed: false,
  amount: 14.5,
  reference: SALE_ID,
  qrCode: '000201',
  qrCodeBase64: 'iVBOR',
};
const PAID: PixOrder = { ...WAITING, paid: true };

const DTO: CreatePixPaymentDto = {
  items: [{ productId: 'product-1', quantity: 2 }],
  date: '2026-12-29',
};

describe('PixPaymentsService', () => {
  let service: PixPaymentsService;
  /** A cobrança "no banco". */
  let stored: Payment;
  let saleTotal: number;

  const manager = {
    create: jest.fn((_target: unknown, data: DeepPartial<Payment>) =>
      Object.assign(new Payment(), data),
    ),
    save: jest.fn((payment: Payment) => {
      stored = Object.assign(payment, { id: 'payment-1' });
      return Promise.resolve(stored);
    }),
    update: jest.fn((_target: unknown, _id: string, data: Partial<Payment>) => {
      Object.assign(stored, data);
      return Promise.resolve();
    }),
    findOneBy: jest.fn(() => Promise.resolve(stored)),
  };

  const payments = {
    findOne: jest.fn(() => Promise.resolve<Payment | null>(Object.assign(new Payment(), stored))),
    find: jest.fn(() => Promise.resolve([Object.assign(new Payment(), stored)])),
    update: jest.fn((_where: unknown, data: Partial<Payment>) => {
      Object.assign(stored, data);
      return Promise.resolve({ affected: 1 });
    }),
  };

  const companies = { existsBy: jest.fn(() => Promise.resolve(true)) };

  const sales = {
    create: jest.fn(
      async (_company: string, _user: string, _dto: object, options: CreateSaleOptions) => {
        const sale = { id: SALE_ID, total: saleTotal } as Sale;
        await options.onSaved?.(manager as unknown as EntityManager, sale);
        return sale;
      },
    ),
    settlePending: jest.fn(() => Promise.resolve(true)),
  };

  const gateway = {
    companySlug: 'doce-teste' as string | null,
    testMode: false,
    createPix: jest.fn<Promise<PixOrder>, [object]>(),
    find: jest.fn<Promise<PixOrder>, [string]>(),
    cancel: jest.fn<Promise<void>, [string]>(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    saleTotal = 14.5;
    gateway.companySlug = 'doce-teste';
    gateway.testMode = false;
    gateway.createPix.mockResolvedValue(WAITING);
    gateway.find.mockResolvedValue(WAITING);
    gateway.cancel.mockResolvedValue(undefined);
    stored = Object.assign(new Payment(), {
      id: 'payment-1',
      companyId: COMPANY_ID,
      saleId: SALE_ID,
      status: PaymentStatus.Pending,
      amount: 14.5,
      providerOrderId: 'ORD1',
      qrCode: '000201',
      qrCodeBase64: 'iVBOR',
      expiresAt: new Date(Date.now() + 60_000),
      paidAt: null,
    });
    const moduleRef = await Test.createTestingModule({
      providers: [
        PixPaymentsService,
        { provide: getRepositoryToken(Payment), useValue: payments },
        { provide: getRepositoryToken(Company), useValue: companies },
        {
          provide: getDataSourceToken(),
          useValue: {
            transaction: (work: (m: typeof manager) => Promise<unknown>) => work(manager),
          },
        },
        { provide: SalesService, useValue: sales },
        { provide: MercadoPagoGateway, useValue: gateway },
      ],
    }).compile();
    service = moduleRef.get(PixPaymentsService);
  });

  /** Status passado a `settlePending` em cada chamada. */
  const settledAs = () => sales.settlePending.mock.calls.map((args: unknown[]) => args[3]);

  describe('create', () => {
    it('cria a venda pendente em Pix e devolve o QR Code', async () => {
      const result = await service.create(COMPANY_ID, 'user-1', DTO);

      expect(sales.create.mock.calls[0][2]).toEqual({ ...DTO, paymentMethod: PaymentMethod.Pix });
      expect(sales.create.mock.calls[0][3].status).toBe(SaleStatus.PendingPayment);
      expect(gateway.createPix).toHaveBeenCalledWith({
        saleId: SALE_ID,
        amount: 14.5,
        idempotencyKey: stored.idempotencyKey,
      });
      expect(result).toMatchObject({
        saleId: SALE_ID,
        status: PaymentStatus.Pending,
        amount: 14.5,
        qrCode: '000201',
      });
      expect(result).not.toHaveProperty('idempotencyKey');
      expect(settledAs()).toEqual([]);
    });

    it('recusa empresa sem Mercado Pago, sem criar a venda', async () => {
      companies.existsBy.mockResolvedValueOnce(false);
      await expect(service.create(COMPANY_ID, 'user-1', DTO)).rejects.toThrow(BadRequestException);

      gateway.companySlug = null;
      await expect(service.create(COMPANY_ID, 'user-1', DTO)).rejects.toThrow(BadRequestException);
      expect(sales.create).not.toHaveBeenCalled();
    });

    it('recusa venda de valor zero, sem chamar o Mercado Pago', async () => {
      saleTotal = 0;

      await expect(service.create(COMPANY_ID, 'user-1', DTO)).rejects.toThrow(BadRequestException);
      expect(gateway.createPix).not.toHaveBeenCalled();
    });

    it('cancela a venda quando o Mercado Pago não gera a cobrança', async () => {
      gateway.createPix.mockRejectedValue(new Error('fora do ar'));

      await expect(service.create(COMPANY_ID, 'user-1', DTO)).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(settledAs()).toEqual([SaleStatus.Cancelled]);
      expect(stored.status).toBe(PaymentStatus.Cancelled);
    });
  });

  describe('getStatus', () => {
    it('conclui a venda quando o Mercado Pago confirma o pagamento', async () => {
      gateway.find.mockResolvedValue(PAID);

      const result = await service.getStatus(COMPANY_ID, SALE_ID);

      expect(settledAs()).toEqual([SaleStatus.Completed]);
      expect(result.status).toBe(PaymentStatus.Approved);
      expect(result.paidAt).toBeInstanceOf(Date);
    });

    it.each([
      ['valor', { amount: 1 }],
      ['referência', { reference: 'outra-venda' }],
    ])('não conclui a venda com %s diferente', async (_name, change) => {
      gateway.find.mockResolvedValue({ ...PAID, ...change });

      const result = await service.getStatus(COMPANY_ID, SALE_ID);

      expect(result.status).toBe(PaymentStatus.Pending);
      expect(settledAs()).toEqual([]);
    });

    it('não consulta de novo antes do intervalo mínimo', async () => {
      payments.update.mockResolvedValueOnce({ affected: 0 });

      await service.getStatus(COMPANY_ID, SALE_ID);

      expect(gateway.find).not.toHaveBeenCalled();
    });

    it('continua pendente se o Mercado Pago não responder', async () => {
      gateway.find.mockRejectedValue(new Error('fora do ar'));

      expect((await service.getStatus(COMPANY_ID, SALE_ID)).status).toBe(PaymentStatus.Pending);
    });

    it('não consulta uma cobrança já encerrada', async () => {
      stored.status = PaymentStatus.Approved;

      await service.getStatus(COMPANY_ID, SALE_ID);

      expect(gateway.find).not.toHaveBeenCalled();
    });

    it('cobrança de outra empresa devolve 404', async () => {
      payments.findOne.mockResolvedValueOnce(null);

      await expect(service.getStatus('company-b', SALE_ID)).rejects.toThrow(NotFoundException);
      expect(payments.findOne).toHaveBeenCalledWith({
        where: { companyId: 'company-b', saleId: SALE_ID },
      });
    });
  });

  describe('cancel', () => {
    it('cancela no Mercado Pago antes de devolver o estoque', async () => {
      const result = await service.cancel(COMPANY_ID, SALE_ID);

      expect(gateway.cancel.mock.invocationCallOrder[0]).toBeLessThan(
        sales.settlePending.mock.invocationCallOrder[0],
      );
      expect(settledAs()).toEqual([SaleStatus.Cancelled]);
      expect(result.status).toBe(PaymentStatus.Cancelled);
    });

    it('conclui a venda se o cliente pagou no instante do cancelamento', async () => {
      gateway.cancel.mockRejectedValue(Object.assign(new Error('conflito'), { status: 409 }));
      gateway.find.mockResolvedValue(PAID);

      const result = await service.cancel(COMPANY_ID, SALE_ID);

      expect(settledAs()).toEqual([SaleStatus.Completed]);
      expect(result.status).toBe(PaymentStatus.Approved);
    });

    it('mantém o estoque reservado e tenta depois se o Mercado Pago não confirmar', async () => {
      gateway.cancel.mockRejectedValue(new Error('fora do ar'));

      await expect(service.cancel(COMPANY_ID, SALE_ID)).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(settledAs()).toEqual([]);
      expect(stored.status).toBe(PaymentStatus.Pending);
      expect(stored.expiresAt.getTime()).toBeLessThanOrEqual(Date.now());
    });

    it('com credencial recusada (401), só cancela a venda no modo de teste', async () => {
      gateway.cancel.mockRejectedValue(Object.assign(new Error('401'), { status: 401 }));
      await expect(service.cancel(COMPANY_ID, SALE_ID)).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(settledAs()).toEqual([]);

      gateway.testMode = true;
      await service.cancel(COMPANY_ID, SALE_ID);
      expect(settledAs()).toEqual([SaleStatus.Cancelled]);
    });
  });

  describe('closeExpired', () => {
    it('encerra as vencidas e segue para a próxima quando uma falha', async () => {
      const other = Object.assign(new Payment(), stored, {
        id: 'payment-2',
        providerOrderId: null,
      });
      payments.find.mockResolvedValue([Object.assign(new Payment(), stored), other]);
      gateway.cancel.mockRejectedValue(new Error('fora do ar'));

      await service.closeExpired();

      expect(settledAs()).toEqual([SaleStatus.Cancelled]);
    });

    it('não faz nada sem o Mercado Pago configurado', async () => {
      gateway.companySlug = null;

      await service.closeExpired();

      expect(payments.find).not.toHaveBeenCalled();
    });
  });
});
