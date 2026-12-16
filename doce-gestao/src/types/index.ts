export interface Product {
  id: string
  name: string
  category: string
  description: string
  cost: number
  price: number
  stock: number
  minStock: number
  active: boolean
  /** Código de barras, único na empresa. Só leitura: a API gera um quando o produto é criado. */
  barcode: string
  barcodeType: BarcodeType
}

/** Dados do formulário de produto (sem o id e sem o código de barras). */
export type ProductInput = Omit<Product, 'id' | 'barcode' | 'barcodeType'>

/** Simbologia do código de barras. */
export type BarcodeType = 'ean13' | 'ean8' | 'code128'

/** Texto da etiqueta, em pontos da impressora (origem no canto superior esquerdo; `top` é o topo da linha). */
export interface LabelText {
  left: number
  top: number
  fontHeight: number
  text: string
}

/** Código de barras da etiqueta: `modules` traz `1` para barra e `0` para espaço, cada um com `moduleWidth` pontos. */
export interface LabelBarcode {
  left: number
  top: number
  height: number
  moduleWidth: number
  type: BarcodeType
  value: string
  modules: string
}

/** Posição de cada elemento da etiqueta, calculada pela API (a mesma do ZPL). */
export interface LabelLayout {
  texts: LabelText[]
  barcode: LabelBarcode
}

export interface Label {
  productId: string
  name: string
  quantity: number
  layout: LabelLayout
}

/** Linha do resumo exibido depois da impressão. */
export interface PrintSummaryItem {
  name: string
  quantity: number
}

/** Resposta de `POST /labels`. */
export interface LabelSheet {
  dpi: number
  widthMm: number
  heightMm: number
  widthDots: number
  heightDots: number
  totalLabels: number
  zpl: string
  labels: Label[]
}

export type UserRole = 'super_admin' | 'admin' | 'staff'

/** Telas que podem ser liberadas para um colaborador. Admins acessam todas. */
export type UserScreen = 'dashboard' | 'products' | 'sales' | 'expenses' | 'reports'

/** Empresa, como listada para o super admin. */
export interface Company {
  id: string
  name: string
  slug: string
  active: boolean
}

/** Usuário logado, como devolvido por /auth/login e /auth/me. */
export interface AuthProfile {
  id: string
  name: string
  username: string
  role: UserRole
  allowedScreens: UserScreen[]
  company: { id: string; name: string; slug: string } | null
}

/** Papéis que um admin pode dar aos usuários da empresa. */
export type CompanyRole = 'admin' | 'staff'

/** Usuário da empresa, como mostrado na tela de Usuários. */
export interface CompanyUser {
  id: string
  name: string
  username: string
  role: CompanyRole
  active: boolean
  allowedScreens: UserScreen[]
}

/** Dados para cadastrar um usuário. O nome de usuário é salvo em minúsculas pela API. */
export interface UserCreateInput {
  name: string
  username: string
  password: string
  role: CompanyRole
  /** Só para colaborador; sem a lista, a API libera todas as telas. */
  allowedScreens?: UserScreen[]
}

/** Campos que podem ser alterados. O nome de usuário não muda depois do cadastro. */
export interface UserUpdateInput {
  name?: string
  password?: string
  role?: CompanyRole
  active?: boolean
  /** Só para colaborador (a API recusa para admin). */
  allowedScreens?: UserScreen[]
}

/** Categorias aceitas pela API de despesas. */
export type ExpenseCategory =
  'fixed_bills' | 'ingredients' | 'packaging' | 'transport' | 'maintenance' | 'other'

export interface Expense {
  id: string
  description: string
  category: ExpenseCategory
  amount: number
  /** Data sem hora, no formato AAAA-MM-DD. */
  date: string
  recurring: boolean
}

/** Dados do formulário de despesa (sem o id). */
export type ExpenseInput = Omit<Expense, 'id'>

/** Dados enviados para registrar uma venda. Preço e custo vêm do cadastro do produto na API. */
export interface SaleInput {
  items: { productId: string; quantity: number }[]
  discount: number
  paymentMethod: string
  /** Data sem hora, no formato AAAA-MM-DD. */
  date: string
}

export interface SaleItem {
  productId: string
  productName: string
  quantity: number
  unitPrice: number
  unitCost: number
}

export interface Sale {
  id: string
  date: string
  items: SaleItem[]
  discount: number
  paymentMethod: string
  total: number
}

/** Formas de pagamento aceitas pela API de vendas. */
export type PaymentMethod = 'pix' | 'cash' | 'debit_card' | 'credit_card' | 'transfer' | 'other'

/** Período dos relatórios, com os dois dias incluídos (`AAAA-MM-DD`). */
export interface ReportPeriod {
  from: string
  to: string
}

/** Totais do período, como devolvidos por /reports/summary. Valores em reais. */
export interface ReportSummary {
  from: string
  to: string
  salesCount: number
  unitsSold: number
  grossSales: number
  discounts: number
  revenue: number
  costOfGoodsSold: number
  grossProfit: number
  expenses: number
  netProfit: number
  averageTicket: number
}

/** Vendas de um produto no período (/reports/products). */
export interface ProductSalesReportItem {
  productId: string
  productName: string
  quantity: number
  revenue: number
  cost: number
  profit: number
}

/** Despesas de uma categoria no período (/reports/expenses-by-category). */
export interface ExpenseCategoryReportItem {
  category: ExpenseCategory
  count: number
  total: number
}

/**
 * Vendas de uma forma de pagamento no período (/reports/sales-by-payment-method).
 * `paymentMethod` fica como `string` para a tela aceitar formas novas da API (ex.: gateway).
 */
export interface PaymentMethodReportItem {
  paymentMethod: string
  salesCount: number
  total: number
}

/** Situação atual de um produto ativo (/reports/stock). */
export interface StockReportItem {
  productId: string
  name: string
  category: string
  stock: number
  minStock: number
  cost: number
  price: number
  stockCost: number
  belowMinimum: boolean
}

export interface StockReport {
  items: StockReportItem[]
  totals: { products: number; units: number; stockCost: number; belowMinimum: number }
}

export type Period = 'daily' | 'weekly' | 'monthly'
export type Section =
  'dashboard' | 'products' | 'product-form' | 'labels' | 'expenses' | 'sales' | 'reports' | 'users'
