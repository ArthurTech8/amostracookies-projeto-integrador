import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, LessThan, Repository } from 'typeorm';
import { Company } from '../companies/entities/company.entity';
import { PaymentMethod } from '../sales/entities/payment-method.enum';
import { SaleStatus } from '../sales/entities/sale-status.enum';
import { SalesService } from '../sales/sales.service';
import type { CreatePixPaymentDto } from './dto/create-pix-payment.dto';
import {
  type PixAvailabilityDto,
  type PixPaymentDto,
  toPixPaymentDto,
} from './dto/pix-payment-response.dto';
import { Payment } from './entities/payment.entity';
import { PaymentStatus } from './entities/payment-status.enum';
import { MercadoPagoGateway, type PixOrder } from './mercado-pago.gateway';

/** Prazo para o cliente pagar no caixa. Depois dele, o estoque reservado volta. */
export const PIX_EXPIRATION_MS = 10 * 60 * 1000;
/** Intervalo mínimo entre consultas da mesma cobrança ao Mercado Pago. */
export const CHECK_INTERVAL_MS = 15 * 1000;
const EXPIRED_BATCH_SIZE = 20;

/**
 * Cobranças Pix da empresa do token. A venda nasce pendente, com o estoque reservado, e só é
 * concluída depois de consultar a cobrança no Mercado Pago. As chamadas ao Mercado Pago ficam
 * fora das transações, para não travar o estoque enquanto a resposta não chega.
 */
@Injectable()
export class PixPaymentsService {
  private readonly logger = new Logger(PixPaymentsService.name);

  constructor(
    @InjectRepository(Payment) private readonly paymentsRepository: Repository<Payment>,
    @InjectRepository(Company) private readonly companiesRepository: Repository<Company>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly salesService: SalesService,
    private readonly gateway: MercadoPagoGateway,
  ) {}

  async getAvailability(companyId: string): Promise<PixAvailabilityDto> {
    return { available: await this.isAvailable(companyId), testMode: this.gateway.testMode };
  }

  /** Reserva o estoque, cria a venda pendente e gera o QR Code. */
  async create(
    companyId: string,
    userId: string,
    dto: CreatePixPaymentDto,
  ): Promise<PixPaymentDto> {
    if (!(await this.isAvailable(companyId))) {
      throw new BadRequestException('O Pix com QR Code não está configurado para esta empresa.');
    }

    let payment!: Payment;
    await this.salesService.create(
      companyId,
      userId,
      { ...dto, paymentMethod: PaymentMethod.Pix },
      {
        status: SaleStatus.PendingPayment,
        // Na mesma transação da venda: não existe venda pendente sem cobrança para vencer.
        onSaved: async (manager, sale) => {
          if (sale.total <= 0) {
            throw new BadRequestException('O valor da venda precisa ser maior que zero.');
          }
          payment = await manager.save(
            manager.create(Payment, {
              companyId,
              saleId: sale.id,
              status: PaymentStatus.Pending,
              amount: sale.total,
              providerOrderId: null,
              idempotencyKey: randomUUID(),
              qrCode: null,
              qrCodeBase64: null,
              expiresAt: new Date(Date.now() + PIX_EXPIRATION_MS),
              lastCheckedAt: null,
              paidAt: null,
            }),
          );
        },
      },
    );

    let order: PixOrder;
    try {
      order = await this.gateway.createPix({
        saleId: payment.saleId,
        amount: payment.amount,
        idempotencyKey: payment.idempotencyKey,
      });
    } catch (error) {
      // Mesmo que a cobrança tenha sido criada, ninguém viu o QR Code: ela vence sem pagamento.
      this.logFailure('criar', payment, error);
      await this.settle(payment, PaymentStatus.Cancelled);
      throw new ServiceUnavailableException(
        'Não foi possível gerar o QR Code no Mercado Pago. A venda foi cancelada e o estoque voltou.',
      );
    }

    await this.paymentsRepository.update(payment.id, {
      providerOrderId: order.id,
      qrCode: order.qrCode,
      qrCodeBase64: order.qrCodeBase64,
    });
    return this.findOne(companyId, payment.saleId);
  }

  /** Situação da cobrança. Consulta o Mercado Pago no máximo uma vez a cada 15 segundos. */
  async getStatus(companyId: string, saleId: string): Promise<PixPaymentDto> {
    const payment = await this.requirePayment(companyId, saleId);
    if (payment.status === PaymentStatus.Pending && payment.providerOrderId) {
      if (await this.claimCheck(payment.id)) {
        try {
          await this.applyOrder(payment, await this.gateway.find(payment.providerOrderId));
        } catch (error) {
          this.logFailure('consultar', payment, error);
        }
      }
    }
    return this.findOne(companyId, saleId);
  }

  /** Cancela a cobrança e devolve o estoque. Se o cliente pagou antes, a venda é concluída. */
  async cancel(companyId: string, saleId: string): Promise<PixPaymentDto> {
    const payment = await this.requirePayment(companyId, saleId);
    if (payment.status === PaymentStatus.Pending) {
      try {
        await this.close(payment);
      } catch (error) {
        this.logFailure('cancelar', payment, error);
        // Vencida agora: a rotina de vencimento tenta de novo no próximo minuto.
        await this.paymentsRepository.update(payment.id, { expiresAt: new Date() });
        throw new ServiceUnavailableException(
          'O Mercado Pago não confirmou o cancelamento. O sistema vai tentar de novo em até um minuto.',
        );
      }
    }
    return this.findOne(companyId, saleId);
  }

  /** Encerra as cobranças vencidas. Uma falha não impede as outras. */
  async closeExpired(): Promise<void> {
    if (!this.gateway.companySlug) return;
    const expired = await this.paymentsRepository.find({
      where: { status: PaymentStatus.Pending, expiresAt: LessThan(new Date()) },
      order: { expiresAt: 'ASC' },
      take: EXPIRED_BATCH_SIZE,
    });
    for (const payment of expired) {
      try {
        await this.close(payment);
      } catch (error) {
        this.logFailure('encerrar', payment, error);
        // Vai para o fim da fila, para não segurar as próximas.
        await this.paymentsRepository.update(payment.id, { expiresAt: new Date() });
      }
    }
  }

  /** Cancela no Mercado Pago e só então devolve o estoque. */
  private async close(payment: Payment): Promise<void> {
    if (!payment.providerOrderId) {
      await this.settle(payment, PaymentStatus.Cancelled);
      return;
    }
    try {
      await this.gateway.cancel(payment.providerOrderId);
    } catch (cancelError) {
      // Pode ter sido paga ou encerrada no mesmo instante: vale o que o Mercado Pago disser.
      const settled = await this.applyOrder(
        payment,
        await this.gateway.find(payment.providerOrderId),
      );
      if (settled) return;
      // O cancelamento pode não aceitar credenciais de teste (401). Nesse modo não há dinheiro real.
      if (!(this.gateway.testMode && httpStatus(cancelError) === 401)) throw cancelError;
    }
    await this.settle(payment, PaymentStatus.Cancelled);
  }

  /** Aplica à venda o que o Mercado Pago informou. Devolve `true` se a cobrança terminou. */
  private async applyOrder(payment: Payment, order: PixOrder): Promise<boolean> {
    if (order.paid) {
      if (order.reference !== payment.saleId || order.amount !== payment.amount) {
        throw new Error('O valor ou a referência do pagamento não confere com a venda.');
      }
      await this.settle(payment, PaymentStatus.Approved);
      return true;
    }
    if (order.closed) {
      await this.settle(payment, PaymentStatus.Cancelled);
      return true;
    }
    if (!payment.qrCode && order.qrCode) {
      await this.paymentsRepository.update(payment.id, {
        qrCode: order.qrCode,
        qrCodeBase64: order.qrCodeBase64,
      });
    }
    return false;
  }

  /** Conclui ou cancela a venda e a cobrança juntas. Repetir não tem efeito. */
  private async settle(
    payment: Payment,
    status: PaymentStatus.Approved | PaymentStatus.Cancelled,
  ): Promise<void> {
    const approved = status === PaymentStatus.Approved;
    await this.dataSource.transaction(async (manager) => {
      const changed = await this.salesService.settlePending(
        manager,
        payment.companyId,
        payment.saleId,
        approved ? SaleStatus.Completed : SaleStatus.Cancelled,
      );
      if (!changed) {
        const current = await manager.findOneBy(Payment, { id: payment.id });
        if (approved && current?.status === PaymentStatus.Cancelled) {
          this.logger.error(`Pix recebido em venda já cancelada: ${payment.saleId}. Estorne.`);
        }
        return;
      }
      await manager.update(Payment, payment.id, { status, paidAt: approved ? new Date() : null });
    });
  }

  /** Reserva a próxima consulta. Só uma requisição por intervalo recebe `true`. */
  private async claimCheck(paymentId: string): Promise<boolean> {
    const now = new Date();
    const limit = new Date(now.getTime() - CHECK_INTERVAL_MS);
    const result = await this.paymentsRepository.update(
      [
        { id: paymentId, lastCheckedAt: IsNull() },
        { id: paymentId, lastCheckedAt: LessThan(limit) },
      ],
      { lastCheckedAt: now },
    );
    return result.affected === 1;
  }

  private async isAvailable(companyId: string): Promise<boolean> {
    const slug = this.gateway.companySlug;
    return slug !== null && (await this.companiesRepository.existsBy({ id: companyId, slug }));
  }

  private async findOne(companyId: string, saleId: string): Promise<PixPaymentDto> {
    return toPixPaymentDto(await this.requirePayment(companyId, saleId));
  }

  private async requirePayment(companyId: string, saleId: string): Promise<Payment> {
    // Cobrança de outra empresa é tratada como inexistente.
    const payment = await this.paymentsRepository.findOne({ where: { companyId, saleId } });
    if (!payment) throw new NotFoundException('Cobrança Pix não encontrada.');
    return payment;
  }

  /** Registra a falha sem token nem dados do pagador. */
  private logFailure(action: string, payment: Payment, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    this.logger.error(
      `Falha ao ${action} a cobrança Pix da venda ${payment.saleId} ` +
        `(HTTP ${httpStatus(error) ?? 'sem resposta'}): ${message}`,
    );
  }
}

function httpStatus(error: unknown): number | null {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : null;
}
