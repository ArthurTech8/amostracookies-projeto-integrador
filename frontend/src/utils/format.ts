import type {
  BaseUnit,
  PackageUnit,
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

/** Arredonda para centavos, para calcular dinheiro sem sobras de ponto flutuante. */
export const roundMoney = (value: number) => Math.round(value * 100) / 100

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

/** Data de hoje em São Paulo: é ela que decide se uma despesa está agendada ou lançada. */
export const todayInSaoPaulo = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

/** Categorias em que se escolhe um item cadastrado em vez de escrever a descrição. */
export const isItemCategory = (category: ExpenseCategory | '') =>
  category === 'ingredients' || category === 'packaging'

export const BASE_UNIT_LABELS: Record<BaseUnit, string> = {
  g: 'Peso (g)',
  ml: 'Volume (ml)',
  un: 'Unidade (un)',
}

export const PACKAGE_UNIT_LABELS: Record<PackageUnit, string> = {
  kg: 'kg',
  g: 'g',
  l: 'L',
  ml: 'ml',
  un: 'un',
}

/** Unidades de pacote que servem para cada unidade base; a primeira é a sugerida. */
export const PACKAGE_UNITS: Record<BaseUnit, PackageUnit[]> = {
  g: ['kg', 'g'],
  ml: ['l', 'ml'],
  un: ['un'],
}

/** Quantidade de compra: `20 kg`, `0,395 L`, `100 un`. */
export const packageQuantityLabel = (value: number, unit: PackageUnit) =>
  `${value.toLocaleString('pt-BR', { maximumFractionDigits: 6 })} ${PACKAGE_UNIT_LABELS[unit]}`

/** Custo por kg, L ou un: `R$ 4,40/kg`. Usa até 4 casas, porque uma embalagem pode custar centavos. */
export const unitCostLabel = (value: number, unit: PackageUnit) =>
  `${value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}/${PACKAGE_UNIT_LABELS[unit]}`

/** Prévia da compra, com as mesmas contas da API (que recalcula tudo ao salvar). */
export const packagePreview = (count: number, size: number, unit: PackageUnit, price: number) => {
  const divisor = unit === 'g' || unit === 'ml' ? 1000 : 1
  const quantityUnit: PackageUnit = unit === 'g' ? 'kg' : unit === 'ml' ? 'l' : unit
  const cents = Math.round(price * 100)
  const sizeThousandths = Math.round(size * 1000)
  return {
    total: (count * cents) / 100,
    totalQuantity: (count * sizeThousandths) / (1000 * divisor),
    quantityUnit,
    unitCost: Math.round((cents * 100_000 * divisor) / sizeThousandths) / 10_000,
  }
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
