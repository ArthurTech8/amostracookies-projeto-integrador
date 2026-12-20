import type { Expense, ExpenseInput, ReportPeriod } from '../types'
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
  /** Despesas da empresa, mais recentes primeiro. Com período, só as lançadas entre `from` e `to`. */
  async list(period?: ReportPeriod): Promise<Expense[]> {
    const query = period ? `?${new URLSearchParams({ from: period.from, to: period.to })}` : ''
    return (await http.get<ApiExpense[]>(`/expenses${query}`)).map(toExpense)
  },
  async create(input: ExpenseInput): Promise<Expense> {
    return toExpense(await http.post<ApiExpense>('/expenses', toPayload(input)))
  },
  /** Exclui a despesa (só admin). */
  async remove(id: string): Promise<void> {
    await http.delete<null>(`/expenses/${id}`)
  },
}
