/** Situação da cobrança no gateway. */
export enum PaymentStatus {
  Pending = 'pending',
  Approved = 'approved',
  /** Cancelada pelo operador, vencida ou recusada na criação. */
  Cancelled = 'cancelled',
}
