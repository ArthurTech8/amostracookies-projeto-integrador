/** Situação da despesa. Não é gravada: sai da data, comparada com hoje em São Paulo. */
export enum ExpenseStatus {
  /** Data futura: fica fora dos totais até o dia chegar. */
  Scheduled = 'scheduled',
  /** Data de hoje ou passada: entra nos totais. */
  Posted = 'posted',
}
