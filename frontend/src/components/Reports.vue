<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Download, FileBarChart, RefreshCw } from 'lucide-vue-next'
import { useReportsStore, type ReportKind } from '../stores/reports'
import {
  currency,
  dateLabel,
  expenseCategoryLabel,
  paymentMethodLabel,
  quantityLabel,
  todayISO,
  totalQuantityLabel,
} from '../utils/format'

const reports = useReportsStore()
const period = ref('monthly')
const kind = ref<ReportKind>('financial')
const from = ref(todayISO().slice(0, 8) + '01')
const to = ref(todayISO())
const start = computed(() => {
  if (period.value === 'custom') return from.value
  const date = new Date(`${todayISO()}T12:00:00`)
  if (period.value === 'weekly') date.setDate(date.getDate() - 6)
  if (period.value === 'monthly') date.setDate(1)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return period.value === 'daily' ? todayISO() : local.toISOString().slice(0, 10)
})
const end = computed(() => (period.value === 'custom' ? to.value : todayISO()))
/** O estoque é a posição atual: não depende do período. */
const usesPeriod = computed(() => kind.value !== 'stock')
const periodReady = computed(() => Boolean(start.value && end.value))

function load() {
  if (usesPeriod.value && !periodReady.value) return
  void reports.load(kind.value, { from: start.value, to: end.value })
}

watch([kind, start, end], load, { immediate: true })

const summary = computed(() => reports.summary)
const expensesTotal = computed(() =>
  reports.expensesByCategory.reduce((sum, item) => sum + item.total, 0),
)
const paymentsTotal = computed(() =>
  reports.salesByPaymentMethod.reduce((sum, item) => sum + item.total, 0),
)

/** Linhas do CSV do relatório que está na tela (valores com ponto decimal, sem símbolo). */
function csvRows(): string[][] {
  const money = (value: number) => value.toFixed(2)
  switch (kind.value) {
    case 'financial': {
      const data = summary.value
      if (!data) return []
      return [
        ['Indicador', 'Valor'],
        ['Vendas', String(data.salesCount)],
        ['Unidades vendidas', String(data.unitsSold)],
        ['Peso vendido (kg)', String(data.weightSold)],
        ['Vendas brutas (R$)', money(data.grossSales)],
        ['Descontos (R$)', money(data.discounts)],
        ['Faturamento (R$)', money(data.revenue)],
        ['Custo dos produtos (R$)', money(data.costOfGoodsSold)],
        ['Lucro bruto (R$)', money(data.grossProfit)],
        ['Despesas (R$)', money(data.expenses)],
        ['Lucro líquido (R$)', money(data.netProfit)],
        ['Ticket médio (R$)', money(data.averageTicket)],
      ]
    }
    case 'sales':
      return [
        [
          'Produto',
          'Unidade',
          'Quantidade',
          'Faturamento bruto (R$)',
          'Custo (R$)',
          'Lucro bruto (R$)',
        ],
        ...reports.productSales.map((item) => [
          item.productName,
          item.measureUnit === 'kg' ? 'kg' : 'un.',
          String(item.quantity),
          money(item.revenue),
          money(item.cost),
          money(item.profit),
        ]),
      ]
    case 'expenses':
      return [
        ['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor (R$)'],
        ...reports.expenses.map((expense) => [
          expense.date,
          expense.description,
          expenseCategoryLabel(expense.category),
          expense.recurring ? 'Recorrente' : 'Variável',
          money(expense.amount),
        ]),
      ]
    case 'payments':
      return [
        ['Forma de pagamento', 'Vendas', 'Total (R$)'],
        ...reports.salesByPaymentMethod.map((item) => [
          paymentMethodLabel(item.paymentMethod),
          String(item.salesCount),
          money(item.total),
        ]),
      ]
    case 'stock':
      return [
        [
          'Produto',
          'Categoria',
          'Unidade',
          'Quantidade',
          'Estoque mínimo',
          'Custo parado (R$)',
          'Situação',
        ],
        ...(reports.stock?.items ?? []).map((item) => [
          item.name,
          item.category,
          item.measureUnit === 'kg' ? 'kg' : 'un.',
          String(item.stock),
          String(item.minStock),
          money(item.stockCost),
          item.belowMinimum ? 'Repor estoque' : 'Disponível',
        ]),
      ]
  }
}

const canExport = computed(() => reports.status === 'ready')

function exportCsv() {
  const csv =
    '﻿' +
    csvRows()
      .map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(';'))
      .join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
  const link = document.createElement('a')
  link.href = url
  link.download = usesPeriod.value
    ? `relatorio-${kind.value}-${start.value}-${end.value}.csv`
    : `relatorio-${kind.value}-${todayISO()}.csv`
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="page-heading">
    <div>
      <p class="eyebrow">ANÁLISE DO NEGÓCIO</p>
      <h1>Relatórios</h1>
      <p class="muted">Acompanhe resultados por período e exporte os dados.</p>
    </div>
    <button class="secondary-btn" :disabled="!canExport" @click="exportCsv">
      <Download :size="17" /> Exportar CSV
    </button>
  </div>
  <section class="panel report-filters">
    <div class="panel-heading">
      <div>
        <h2>Filtros do relatório</h2>
        <p class="muted">Escolha o intervalo e o tipo de análise.</p>
      </div>
      <FileBarChart :size="21" class="pink-text" />
    </div>
    <div class="filter-row">
      <label v-if="usesPeriod" class="field"
        >Período<select v-model="period">
          <option value="daily">Diário (hoje)</option>
          <option value="weekly">Últimos 7 dias</option>
          <option value="monthly">Este mês</option>
          <option value="custom">Personalizado</option>
        </select></label
      ><label v-if="usesPeriod && period === 'custom'" class="field"
        >De<input v-model="from" type="date" /></label
      ><label v-if="usesPeriod && period === 'custom'" class="field"
        >Até<input v-model="to" type="date" :min="from" /></label
      ><label class="field grow"
        >Tipo de relatório<select v-model="kind">
          <option value="financial">Financeiro</option>
          <option value="sales">Vendas por produto</option>
          <option value="expenses">Despesas</option>
          <option value="payments">Formas de pagamento</option>
          <option value="stock">Estoque atual</option>
        </select></label
      >
    </div>
    <p v-if="usesPeriod && periodReady" class="filter-range">
      Período analisado: <strong>{{ dateLabel(start) }} até {{ dateLabel(end) }}</strong>
    </p>
    <p v-else-if="usesPeriod" class="filter-range">Informe as datas inicial e final.</p>
    <p v-else class="filter-range">Posição atual dos produtos ativos.</p>
  </section>

  <section v-if="reports.status === 'loading'" class="panel">
    <div class="empty-state"><strong>Carregando relatório...</strong></div>
  </section>
  <section v-else-if="reports.status === 'error'" class="panel">
    <div class="empty-state">
      <strong>Não foi possível carregar o relatório</strong>
      <p>{{ reports.error }}</p>
      <button class="small-btn" @click="load"><RefreshCw :size="14" /> Tentar de novo</button>
    </div>
  </section>

  <template v-else-if="reports.status === 'ready'">
    <template v-if="kind === 'financial' && summary">
      <div class="summary-grid">
        <article class="metric-card">
          <div class="metric-top"><span>Faturamento</span></div>
          <strong>{{ currency(summary.revenue) }}</strong><small
            >{{ summary.salesCount }} venda(s) no período</small
          >
        </article>
        <article class="metric-card">
          <div class="metric-top"><span>Custo vendido</span></div>
          <strong>{{ currency(summary.costOfGoodsSold) }}</strong><small
            >{{ totalQuantityLabel(summary.unitsSold, summary.weightSold) }} vendida(s)</small
          >
        </article>
        <article class="metric-card">
          <div class="metric-top"><span>Despesas</span></div>
          <strong>{{ currency(summary.expenses) }}</strong><small
            >Despesas lançadas no período</small
          >
        </article>
        <article class="metric-card">
          <div class="metric-top"><span>Lucro líquido</span></div>
          <strong :class="summary.netProfit >= 0 ? 'positive' : 'negative'">{{
            currency(summary.netProfit)
          }}</strong><small>Ticket médio: {{ currency(summary.averageTicket) }}</small>
        </article>
      </div>
      <section class="panel table-panel">
        <div class="panel-heading">
          <div>
            <h2>Composição do resultado</h2>
            <p class="muted">Detalhamento financeiro do período.</p>
          </div>
        </div>
        <div class="finance-line">
          <span>Vendas brutas</span><strong>{{ currency(summary.grossSales) }}</strong>
        </div>
        <div class="finance-line">
          <span>(−) Descontos</span><strong>{{ currency(summary.discounts) }}</strong>
        </div>
        <div class="finance-line">
          <span>Faturamento</span><strong>{{ currency(summary.revenue) }}</strong>
        </div>
        <div class="finance-line">
          <span>(−) Custo dos produtos</span
          ><strong>{{ currency(summary.costOfGoodsSold) }}</strong>
        </div>
        <div class="finance-line">
          <span>Lucro bruto</span><strong>{{ currency(summary.grossProfit) }}</strong>
        </div>
        <div class="finance-line">
          <span>(−) Despesas lançadas</span><strong>{{ currency(summary.expenses) }}</strong>
        </div>
        <div class="finance-total">
          <span>Lucro líquido</span><strong>{{ currency(summary.netProfit) }}</strong>
        </div>
      </section>
    </template>

    <section v-else-if="kind === 'sales'" class="panel table-panel">
      <div class="panel-heading">
        <div>
          <h2>Vendas por produto</h2>
          <p class="muted">
            {{ totalQuantityLabel(summary?.unitsSold ?? 0, summary?.weightSold ?? 0) }} vendida(s) ·
            {{ summary?.salesCount ?? 0 }} venda(s)
          </p>
        </div>
      </div>
      <div v-if="reports.productSales.length" class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Produto</th>
              <th>Quantidade</th>
              <th>Faturamento bruto dos itens</th>
              <th>Custo</th>
              <th>Lucro bruto</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in reports.productSales" :key="item.productId">
              <td>
                <strong>{{ item.productName }}</strong>
              </td>
              <td>{{ quantityLabel(item.quantity, item.measureUnit) }}</td>
              <td>{{ currency(item.revenue) }}</td>
              <td>{{ currency(item.cost) }}</td>
              <td :class="item.profit >= 0 ? 'positive' : 'negative'">
                {{ currency(item.profit) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="empty-state"><p>Não há vendas neste período.</p></div>
    </section>

    <template v-else-if="kind === 'expenses'">
      <section class="panel table-panel">
        <div class="panel-heading">
          <div>
            <h2>Despesas por categoria</h2>
            <p class="muted">Total: {{ currency(expensesTotal) }}</p>
          </div>
        </div>
        <div v-if="reports.expensesByCategory.length" class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Categoria</th>
                <th>Lançamentos</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in reports.expensesByCategory" :key="item.category">
                <td>{{ expenseCategoryLabel(item.category) }}</td>
                <td>{{ item.count }}</td>
                <td class="table-money">{{ currency(item.total) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="empty-state"><p>Não há despesas neste período.</p></div>
      </section>
      <section v-if="reports.expenses.length" class="panel table-panel">
        <div class="panel-heading">
          <div>
            <h2>Despesas no período</h2>
            <p class="muted">{{ reports.expenses.length }} lançamento(s)</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Tipo</th>
                <th>Valor</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="expense in reports.expenses" :key="expense.id">
                <td>{{ dateLabel(expense.date) }}</td>
                <td>{{ expense.description }}</td>
                <td>{{ expenseCategoryLabel(expense.category) }}</td>
                <td>{{ expense.recurring ? 'Recorrente' : 'Variável' }}</td>
                <td class="table-money">{{ currency(expense.amount) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <section v-else-if="kind === 'payments'" class="panel table-panel">
      <div class="panel-heading">
        <div>
          <h2>Vendas por forma de pagamento</h2>
          <p class="muted">Faturamento (com desconto): {{ currency(paymentsTotal) }}</p>
        </div>
      </div>
      <div v-if="reports.salesByPaymentMethod.length" class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Forma de pagamento</th>
              <th>Vendas</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in reports.salesByPaymentMethod" :key="item.paymentMethod">
              <td>{{ paymentMethodLabel(item.paymentMethod) }}</td>
              <td>{{ item.salesCount }}</td>
              <td class="table-money">{{ currency(item.total) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="empty-state"><p>Não há vendas neste período.</p></div>
    </section>

    <section v-else-if="kind === 'stock' && reports.stock" class="panel table-panel">
      <div class="panel-heading">
        <div>
          <h2>Posição atual do estoque</h2>
          <p class="muted">
            {{ reports.stock.totals.products }} produto(s) ativo(s) ·
            {{ totalQuantityLabel(reports.stock.totals.units, reports.stock.totals.weight) }} ·
            custo parado {{ currency(reports.stock.totals.stockCost) }} ·
            {{ reports.stock.totals.belowMinimum }} para repor
          </p>
        </div>
      </div>
      <div v-if="reports.stock.items.length" class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Produto</th>
              <th>Categoria</th>
              <th>Quantidade</th>
              <th>Estoque mínimo</th>
              <th>Custo parado</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in reports.stock.items" :key="item.productId">
              <td>{{ item.name }}</td>
              <td>{{ item.category }}</td>
              <td>{{ quantityLabel(item.stock, item.measureUnit) }}</td>
              <td>{{ quantityLabel(item.minStock, item.measureUnit) }}</td>
              <td class="table-money">{{ currency(item.stockCost) }}</td>
              <td>
                <span class="status" :class="{ inactive: item.belowMinimum }">{{
                  item.belowMinimum ? 'Repor estoque' : 'Disponível'
                }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="empty-state"><p>Nenhum produto ativo cadastrado.</p></div>
    </section>
  </template>
</template>
