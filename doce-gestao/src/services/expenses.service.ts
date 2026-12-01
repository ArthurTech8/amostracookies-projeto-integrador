import type { Expense, ExpenseInput } from '../types'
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
  }
}

/** Envia só os campos aceitos pela API (ela recusa campos desconhecidos). */
function toPayload(input: ExpenseInput): ExpenseInput {
  return {
    description: input.description,
    category: input.category,
    amount: input.amount,
    date: input.date,
    recurring: input.recurring,
  }
}

export const expensesService = {
  /** Despesas da empresa, mais recentes primeiro. */
  async list(): Promise<Expense[]> {
    return (await http.get<ApiExpense[]>('/expenses')).map(toExpense)
  },
  async create(input: ExpenseInput): Promise<Expense> {
    return toExpense(await http.post<ApiExpense>('/expenses', toPayload(input)))
  },
  /** Exclui a despesa (só admin). */
  async remove(id: string): Promise<void> {
    await http.delete<null>(`/expenses/${id}`)
  },
}
