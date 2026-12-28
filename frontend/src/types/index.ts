/** Como o produto é vendido: por unidade ou por peso (kg). */
export type MeasureUnit = 'unit' | 'kg'

export interface Product {
  id: string
  name: string
  category: string
  description: string
  /** Unidade de custo, preço e estoque. */
  measureUnit: MeasureUnit
  cost: number
  price: number
  stock: number
  minStock: number
  active: boolean
}

/** Dados do formulário de produto (sem o id). */
export type ProductInput = Omit<Product, 'id'>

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

/** Agendada (data futura em São Paulo, fora dos totais) ou lançada. */
export type ExpenseStatus = 'scheduled' | 'posted'

/** Unidade base do ingrediente ou embalagem: peso, volume ou unidade. */
export type BaseUnit = 'g' | 'ml' | 'un'

/** Unidade do tamanho do pacote. */
export type PackageUnit = 'kg' | 'g' | 'l' | 'ml' | 'un'

/** Ingrediente ou embalagem cadastrado para as compras. */
export interface ExpenseItem {
  id: string
  name: string
  baseUnit: BaseUnit
}

export type ExpenseItemInput = Omit<ExpenseItem, 'id'>

export interface Expense {
  id: string
  /** Texto livre ou, na compra de um item, o nome do item. */
  description: string
  category: ExpenseCategory
  amount: number
  /** Data sem hora, no formato AAAA-MM-DD. */
  date: string
  recurring: boolean
  status: ExpenseStatus
  /** Os campos abaixo são nulos quando a despesa não é a compra de um item cadastrado. */
  item: ExpenseItem | null
  packageCount: number | null
  packageSize: number | null
  packageUnit: PackageUnit | null
  packagePrice: number | null
  supplier: string | null
  /** Quantidade total, em `quantityUnit` (kg, l ou un). */
  totalQuantity: number | null
  quantityUnit: PackageUnit | null
  /** Custo por `quantityUnit`, com até 4 casas. */
  unitCost: number | null
}

interface ExpenseBaseInput {
  category: ExpenseCategory
  date: string
  recurring: boolean
}

/** Despesa com descrição e valor. */
export interface PlainExpenseInput extends ExpenseBaseInput {
  description: string
  amount: number
}

/** Compra de um item cadastrado: a API calcula o valor total. */
export interface PackageExpenseInput extends ExpenseBaseInput {
  itemId: string
  packageCount: number
  packageSize: number
  packageUnit: PackageUnit
  packagePrice: number
  supplier: string
}

export type ExpenseInput = PlainExpenseInput | PackageExpenseInput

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
  measureUnit: MeasureUnit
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
  /** Peso vendido, em kg. */
  weightSold: number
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
  measureUnit: MeasureUnit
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
  measureUnit: MeasureUnit
  stock: number
  minStock: number
  cost: number
  price: number
  stockCost: number
  belowMinimum: boolean
}

export interface StockReport {
  items: StockReportItem[]
  totals: {
    products: number
    units: number
    weight: number
    stockCost: number
    belowMinimum: number
  }
}

export type Period = 'daily' | 'weekly' | 'monthly'
export type Section =
  'dashboard' | 'products' | 'product-form' | 'expenses' | 'sales' | 'reports' | 'users'
