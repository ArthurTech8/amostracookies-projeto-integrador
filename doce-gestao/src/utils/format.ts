import type { ExpenseCategory, UserRole } from '../types'

/** Nome de cada perfil de acesso, como exibido na tela. */
export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super admin',
  admin: 'Administrador',
  staff: 'Colaborador',
}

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
