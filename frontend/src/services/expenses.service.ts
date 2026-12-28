import type {
  Expense,
  ExpenseInput,
  ExpenseItem,
  ExpenseItemInput,
  ExpenseStatus,
  ReportPeriod,
} from '../types'
import { http } from './http'

/** Formato devolvido pela API (com campos que a tela não usa). */
interface ApiExpense extends Expense {
  companyId: string
  createdById: string
  createdAt: string
  updatedAt: string
}

function toExpense(api: ApiExpense): Expense {
  return {
    id: api.id,
    description: api.description,
    category: api.category,
    amount: api.amount,
    date: api.date,
    recurring: api.recurring,
    status: api.status,
    item: api.item,
    packageCount: api.packageCount,
    packageSize: api.packageSize,
    packageUnit: api.packageUnit,
    packagePrice: api.packagePrice,
    supplier: api.supplier,
    totalQuantity: api.totalQuantity,
    quantityUnit: api.quantityUnit,
    unitCost: api.unitCost,
  }
}

export const expensesService = {
  /** Despesas da empresa, mais recentes primeiro. Filtros: período e situação (lançada ou agendada). */
  async list(period?: ReportPeriod, status?: ExpenseStatus): Promise<Expense[]> {
    const params = new URLSearchParams({
      ...(period && { from: period.from, to: period.to }),
      ...(status && { status }),
    }).toString()
    return (await http.get<ApiExpense[]>(`/expenses${params && `?${params}`}`)).map(toExpense)
  },
  async create(input: ExpenseInput): Promise<Expense> {
    return toExpense(await http.post<ApiExpense>('/expenses', input))
  },
  /** Altera a despesa (só admin). */
  async update(id: string, input: ExpenseInput): Promise<Expense> {
    return toExpense(await http.patch<ApiExpense>(`/expenses/${id}`, input))
  },
  /** "Lançar agora": a data da despesa agendada vira hoje (só admin). */
  async postNow(id: string): Promise<Expense> {
    return toExpense(await http.post<ApiExpense>(`/expenses/${id}/post-now`))
  },
  /** Exclui a despesa (só admin). */
  async remove(id: string): Promise<void> {
    await http.delete<null>(`/expenses/${id}`)
  },
}

/** Ingredientes e embalagens cadastrados para as compras. */
export const expenseItemsService = {
  list: () => http.get<ExpenseItem[]>('/expense-items'),
  /** Nome repetido (mesmo mudando acento, maiúsculas ou espaços) devolve erro. */
  create: (input: ExpenseItemInput) => http.post<ExpenseItem>('/expense-items', input),
}
