import type {
  ExpenseCategory,
  MeasureUnit,
  PaymentMethod,
  SaleItem,
  UserRole,
  UserScreen,
} from '../types'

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

/** Quantidade com a unidade: `6 un.` ou `1,350 kg`. */
export const quantityLabel = (value: number, unit: MeasureUnit) =>
  unit === 'kg'
    ? `${value.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kg`
    : `${value} un.`

/** Item da venda no histórico: `2x Cupcake` ou `1,350 kg Bolo`. */
export const saleItemLabel = (item: SaleItem) =>
  item.measureUnit === 'kg'
    ? `${quantityLabel(item.quantity, 'kg')} ${item.productName}`
    : `${item.quantity}x ${item.productName}`

/** Junta os totais por unidade e por peso; o peso só aparece quando há algum. */
export const totalQuantityLabel = (units: number, weight: number) =>
  weight > 0 ? `${units} unidade(s) + ${quantityLabel(weight, 'kg')}` : `${units} unidade(s)`

/** Preço com `/kg` quando o produto é vendido por peso. */
export const priceLabel = (value: number, unit: MeasureUnit) =>
  unit === 'kg' ? `${currency(value)}/kg` : currency(value)

/** Arredonda para 3 casas (gramas), para somar quantidades sem sobras de ponto flutuante. */
export const roundQuantity = (value: number) => Math.round(value * 1000) / 1000

/** Produto por unidade só aceita inteiro; por kg, aceita até 3 casas (gramas). */
export const isValidQuantity = (value: unknown, unit: MeasureUnit): value is number => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return false
  return unit === 'kg' ? roundQuantity(value) === value : Number.isInteger(value)
}

/** Passo do campo de quantidade. */
export const quantityStep = (unit: MeasureUnit) => (unit === 'kg' ? '0.001' : '1')

/** Valor da linha em reais, arredondado em centavos como a API faz. */
export const lineTotal = (price: number, quantity: number) =>
  Math.round((Math.round(price * 100) * Math.round(quantity * 1000)) / 1000) / 100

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
