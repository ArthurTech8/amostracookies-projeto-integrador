/** Situação de uma venda. Só as concluídas entram no histórico, na Visão geral e nos relatórios. */
export enum SaleStatus {
  /** Aguardando a confirmação do pagamento. O estoque já está reservado. */
  PendingPayment = 'pending_payment',
  Completed = 'completed',
  /** Cancelada, com o estoque já devolvido. */
  Cancelled = 'cancelled',
}
