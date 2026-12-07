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
}

/** Dados do formulário de produto (sem o id). */
export type ProductInput = Omit<Product, 'id'>

export type UserRole = 'super_admin' | 'admin' | 'staff'

/** Usuário logado, como devolvido por /auth/login e /auth/me. */
export interface AuthProfile {
  id: string
  name: string
  username: string
  role: UserRole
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
}

/** Dados para cadastrar um usuário. O nome de usuário é salvo em minúsculas pela API. */
export interface UserCreateInput {
  name: string
  username: string
  password: string
  role: CompanyRole
}

/** Campos que podem ser alterados. O nome de usuário não muda depois do cadastro. */
export interface UserUpdateInput {
  name?: string
  password?: string
  role?: CompanyRole
  active?: boolean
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

export type Period = 'daily' | 'weekly' | 'monthly'
export type Section =
  'dashboard' | 'products' | 'product-form' | 'expenses' | 'sales' | 'reports' | 'users'
