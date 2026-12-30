import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MercadoPagoConfig, Order } from 'mercadopago';
import type { Env, MercadoPagoEnv } from '../../config/env.validation';

/**
 * Vencimento do Pix no Mercado Pago, que aceita no mínimo 30 minutos. O prazo do caixa é menor
 * e controlado por nós; este só vale se o nosso cancelamento não chegar ao Mercado Pago.
 */
const PROVIDER_EXPIRATION = 'PT35M';
const REQUEST_TIMEOUT_MS = 8000;
const MAX_RETRIES = 1;

/** Comprador de teste: com o nome APRO, o Mercado Pago aprova o Pix sozinho. */
const TEST_PAYER = { email: 'test_payer@example.com', first_name: 'APRO' };

const CLOSED_STATUSES = ['canceled', 'cancelled', 'expired', 'failed', 'refunded'];

type OrderResponse = Awaited<ReturnType<Order['get']>>;

/** O que o sistema precisa saber de uma cobrança no Mercado Pago. */
export interface PixOrder {
  id: string;
  /** Pago e com o dinheiro creditado. */
  paid: boolean;
  /** Encerrado sem pagamento: não pode mais ser pago. */
  closed: boolean;
  amount: number;
  reference: string | null;
  qrCode: string | null;
  qrCodeBase64: string | null;
}

export interface CreatePixOrderInput {
  saleId: string;
  /** Valor em reais. */
  amount: number;
  idempotencyKey: string;
}

/** Único ponto que fala com a API do Mercado Pago (Checkout Transparente, API de Orders). */
@Injectable()
export class MercadoPagoGateway {
  private readonly settings: MercadoPagoEnv | null;

  constructor(config: ConfigService<Env, true>) {
    this.settings = config.get('MERCADO_PAGO', { infer: true });
  }

  /** Código da única empresa que recebe pelo Mercado Pago, ou `null` se não estiver configurado. */
  get companySlug(): string | null {
    return this.settings?.companySlug ?? null;
  }

  get testMode(): boolean {
    return this.settings?.testMode ?? false;
  }

  /** Cria a cobrança. As novas tentativas usam a mesma chave e não geram outra cobrança. */
  async createPix(input: CreatePixOrderInput): Promise<PixOrder> {
    const settings = this.requireSettings();
    const amount = input.amount.toFixed(2);
    const order = await this.newClient().create({
      body: {
        type: 'online',
        processing_mode: 'automatic',
        external_reference: input.saleId,
        total_amount: amount,
        payer: settings.testMode ? TEST_PAYER : { email: settings.payerEmail },
        transactions: {
          payments: [
            {
              amount,
              payment_method: { id: 'pix', type: 'bank_transfer' },
              expiration_time: PROVIDER_EXPIRATION,
            },
          ],
        },
      },
      requestOptions: { idempotencyKey: input.idempotencyKey },
    });
    return toPixOrder(order);
  }

  async find(orderId: string): Promise<PixOrder> {
    return toPixOrder(await this.newClient().get({ id: orderId }));
  }

  /** Falha se a cobrança já foi paga ou encerrada. */
  async cancel(orderId: string): Promise<void> {
    await this.newClient().cancel({ id: orderId });
  }

  /**
   * Um cliente por chamada: o SDK guarda as opções de uma chamada no próprio cliente, e a chave de
   * idempotência da criação seria reenviada no cancelamento.
   */
  private newClient(): Order {
    return new Order(
      new MercadoPagoConfig({
        accessToken: this.requireSettings().accessToken,
        options: { timeout: REQUEST_TIMEOUT_MS, maxRetries: MAX_RETRIES },
      }),
    );
  }

  private requireSettings(): MercadoPagoEnv {
    if (!this.settings) throw new Error('Mercado Pago não configurado.');
    return this.settings;
  }
}

function toPixOrder(order: OrderResponse): PixOrder {
  if (!order.id) throw new Error('O Mercado Pago respondeu sem o identificador da cobrança.');
  const method = order.transactions?.payments?.[0]?.payment_method;
  return {
    id: order.id,
    paid: order.status === 'processed' && order.status_detail === 'accredited',
    closed: CLOSED_STATUSES.includes(order.status ?? ''),
    amount: Number(order.total_amount),
    reference: order.external_reference ?? null,
    qrCode: method?.qr_code ?? null,
    qrCodeBase64: method?.qr_code_base64 ?? null,
  };
}
