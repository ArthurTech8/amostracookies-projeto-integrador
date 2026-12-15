import type {
  ExpenseCategoryReportItem,
  PaymentMethodReportItem,
  ProductSalesReportItem,
  ReportPeriod,
  ReportSummary,
  StockReport,
} from '../types'
import { http } from './http'

/** Query string do período (`?from=AAAA-MM-DD&to=AAAA-MM-DD`), com os dois dias incluídos. */
function periodQuery(period: ReportPeriod): string {
  return `?${new URLSearchParams({ from: period.from, to: period.to })}`
}

/** Relatórios da empresa logada. As somas são feitas pela API. */
export const reportsService = {
  /** Faturamento, custos, despesas e lucro do período. */
  summary(period: ReportPeriod): Promise<ReportSummary> {
    return http.get<ReportSummary>(`/reports/summary${periodQuery(period)}`)
  },
  /** Vendas por produto, dos mais vendidos para os menos vendidos. */
  productSales(period: ReportPeriod): Promise<ProductSalesReportItem[]> {
    return http.get<ProductSalesReportItem[]>(`/reports/products${periodQuery(period)}`)
  },
  /** Despesas por categoria, da maior para a menor. */
  expensesByCategory(period: ReportPeriod): Promise<ExpenseCategoryReportItem[]> {
    return http.get<ExpenseCategoryReportItem[]>(
      `/reports/expenses-by-category${periodQuery(period)}`,
    )
  },
  /** Vendas por forma de pagamento, da maior para a menor. */
  salesByPaymentMethod(period: ReportPeriod): Promise<PaymentMethodReportItem[]> {
    return http.get<PaymentMethodReportItem[]>(
      `/reports/sales-by-payment-method${periodQuery(period)}`,
    )
  },
  /** Estoque atual dos produtos ativos (não depende de período). */
  stock(): Promise<StockReport> {
    return http.get<StockReport>('/reports/stock')
  },
}
