import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '../../../common/transformers/decimal.transformer';
import { Company } from '../../companies/entities/company.entity';
import { Sale } from '../../sales/entities/sale.entity';
import { PaymentStatus } from './payment-status.enum';

/** Cobrança Pix de uma venda no Mercado Pago. Cada venda tem no máximo uma. */
@Entity('payments')
@Index('UQ_payments_sale', ['saleId'], { unique: true })
@Index('UQ_payments_provider_order', ['providerOrderId'], { unique: true })
@Index('IDX_payments_status_expires', ['status', 'expiresAt'])
@Check('CHK_payments_amount', '"amount" > 0')
export class Payment {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_payments' })
  id!: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId!: string;

  @ManyToOne(() => Company, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'company_id', foreignKeyConstraintName: 'FK_payments_company' })
  company?: Company;

  @Column({ name: 'sale_id', type: 'uuid' })
  saleId!: string;

  // Uma por venda, garantido pelo índice UQ_payments_sale.
  @ManyToOne(() => Sale, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'sale_id', foreignKeyConstraintName: 'FK_payments_sale' })
  sale?: Sale;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    enumName: 'payment_status',
    default: PaymentStatus.Pending,
  })
  status!: PaymentStatus;

  /** Valor cobrado, em reais. */
  @Column({ type: 'numeric', precision: 12, scale: 2, transformer: decimalTransformer })
  amount!: number;

  /** Identificador da order no Mercado Pago. Vazio até o Mercado Pago responder. */
  @Column({ name: 'provider_order_id', type: 'varchar', length: 64, nullable: true })
  providerOrderId!: string | null;

  /** Repetida nas novas tentativas de criação, para não gerar duas cobranças. */
  @Column({ name: 'idempotency_key', type: 'uuid' })
  idempotencyKey!: string;

  /** Pix Copia e Cola. */
  @Column({ name: 'qr_code', type: 'text', nullable: true })
  qrCode!: string | null;

  /** Imagem do QR Code em Base64, sem o prefixo `data:`. */
  @Column({ name: 'qr_code_base64', type: 'text', nullable: true })
  qrCodeBase64!: string | null;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  /** Última consulta ao Mercado Pago, para limitar a frequência. */
  @Column({ name: 'last_checked_at', type: 'timestamptz', nullable: true })
  lastCheckedAt!: Date | null;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
