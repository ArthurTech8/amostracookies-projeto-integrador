import { defineStore } from 'pinia'
import { ref } from 'vue'
import { expensesService } from '../services/expenses.service'
import { ApiError, errorMessage } from '../services/http'
import { reportsService } from '../services/reports.service'
import type {
  Expense,
  ExpenseCategoryReportItem,
  PaymentMethodReportItem,
  ProductSalesReportItem,
  ReportPeriod,
  ReportSummary,
  StockReport,
} from '../types'
import { useAuthStore } from './auth'

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Tipos de relatório da tela de Relatórios. */
export type ReportKind = 'financial' | 'sales' | 'expenses' | 'payments' | 'stock'

/** Relatórios da empresa logada, calculados pela API. Só busca o que o tipo escolhido usa. */
export const useReportsStore = defineStore('reports', () => {
  const status = ref<LoadStatus>('idle')
  const error = ref<string | null>(null)
  const summary = ref<ReportSummary | null>(null)
  const productSales = ref<ProductSalesReportItem[]>([])
  const expensesByCategory = ref<ExpenseCategoryReportItem[]>([])
  const expenses = ref<Expense[]>([])
  const salesByPaymentMethod = ref<PaymentMethodReportItem[]>([])
  const stock = ref<StockReport | null>(null)

  /** Cada carga ganha um número; a resposta de uma carga antiga (filtro trocado) é ignorada. */
  let lastRequest = 0

  async function fetchKind(kind: ReportKind, period: ReportPeriod) {
    switch (kind) {
      case 'financial':
        summary.value = await reportsService.summary(period)
        return
      case 'sales': {
        const [items, totals] = await Promise.all([
          reportsService.productSales(period),
          reportsService.summary(period),
        ])
        productSales.value = items
        summary.value = totals
        return
      }
      case 'expenses': {
        const [byCategory, list] = await Promise.all([
          reportsService.expensesByCategory(period),
          expensesService.list(period, 'posted'),
        ])
        expensesByCategory.value = byCategory
        expenses.value = list
        return
      }
      case 'payments':
        salesByPaymentMethod.value = await reportsService.salesByPaymentMethod(period)
        return
      case 'stock':
        stock.value = await reportsService.stock()
        return
    }
  }

  async function load(kind: ReportKind, period: ReportPeriod) {
    const request = ++lastRequest
    status.value = 'loading'
    error.value = null
    try {
      await fetchKind(kind, period)
      if (request === lastRequest) status.value = 'ready'
    } catch (caught) {
      if (request !== lastRequest) return
      error.value = errorMessage(caught)
      status.value = 'error'
      // 403: o perfil mudou (ex.: tela retirada por um admin); atualiza a sessão.
      if (caught instanceof ApiError && caught.status === 403) {
        await useAuthStore().refreshProfile()
      }
    }
  }

  /** Limpa os relatórios ao sair, para não mostrar dados de outra empresa no próximo login. */
  function reset() {
    lastRequest++
    status.value = 'idle'
    error.value = null
    summary.value = null
    productSales.value = []
    expensesByCategory.value = []
    expenses.value = []
    salesByPaymentMethod.value = []
    stock.value = null
  }

  return {
    status,
    error,
    summary,
    productSales,
    expensesByCategory,
    expenses,
    salesByPaymentMethod,
    stock,
    load,
    reset,
  }
})
