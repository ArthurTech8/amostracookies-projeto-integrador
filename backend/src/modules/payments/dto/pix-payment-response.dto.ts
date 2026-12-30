import type { Payment } from '../entities/payment.entity';
import { PaymentStatus } from '../entities/payment-status.enum';

export class PixAvailabilityDto {
  /** `false` quando a empresa não tem o Mercado Pago configurado. */
  available!: boolean;
  /** Em modo de teste, nenhum pagamento é real. */
  testMode!: boolean;
}

export class PixPaymentDto {
  saleId!: string;
  status!: PaymentStatus;
  amount!: number;
  /** Pix Copia e Cola. Pode chegar vazio se o Mercado Pago ainda estiver gerando a cobrança. */
  qrCode!: string | null;
  /** Imagem PNG do QR Code em Base64, sem o prefixo `data:`. */
  qrCodeBase64!: string | null;
  expiresAt!: Date;
  paidAt!: Date | null;
}

export function toPixPaymentDto(payment: Payment): PixPaymentDto {
  return {
    saleId: payment.saleId,
    status: payment.status,
    amount: payment.amount,
    qrCode: payment.qrCode,
    qrCodeBase64: payment.qrCodeBase64,
    expiresAt: payment.expiresAt,
    paidAt: payment.paidAt,
  };
}
