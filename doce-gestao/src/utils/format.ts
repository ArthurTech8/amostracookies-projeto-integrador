import type { ExpenseCategory, PaymentMethod, UserRole, UserScreen } from '../types'

/** Nome de cada perfil de acesso, como exibido na tela. */
export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super admin',
  admin: 'Administrador',
  staff: 'Colaborador',
}

/** Nome de cada tela que pode ser liberada, na ordem do menu. */
export const SCREEN_LABELS: Record<UserScreen, string> = {
  dashboard: 'Visão geral',
  products: 'Produtos e estoque',
  sales: 'Vendas',
  expenses: 'Despesas',
  reports: 'Relatórios',
}

/** Todas as telas, na ordem do menu. */
export const ALL_SCREENS = Object.keys(SCREEN_LABELS) as UserScreen[]

/** Rótulo exibido na tela para cada categoria de despesa, na ordem do formulário. */
export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  fixed_bills: 'Contas fixas',
  ingredients: 'Ingredientes',
  packaging: 'Embalagens',
  transport: 'Transporte',
  maintenance: 'Manutenção',
  other: 'Outros',
}

export const currency = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

export const dateLabel = (value: string) =>
  new Intl.DateTimeFormat('pt-BR').format(new Date(`${value}T12:00:00`))

export const todayISO = () => {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

export const expenseCategoryLabel = (category: ExpenseCategory) => EXPENSE_CATEGORY_LABELS[category]

/** Rótulo exibido na tela para cada forma de pagamento. */
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  cash: 'Dinheiro',
  debit_card: 'Cartão de débito',
  credit_card: 'Cartão de crédito',
  transfer: 'Transferência',
  other: 'Outro',
}

const isPaymentMethod = (value: string): value is PaymentMethod => value in PAYMENT_METHOD_LABELS

/** Rótulo da forma de pagamento; uma forma nova da API (ex.: gateway) aparece com o valor original. */
export const paymentMethodLabel = (value: string) =>
  isPaymentMethod(value) ? PAYMENT_METHOD_LABELS[value] : value
