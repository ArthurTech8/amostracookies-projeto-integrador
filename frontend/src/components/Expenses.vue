<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  CalendarClock,
  CircleCheck,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Trash2,
} from 'lucide-vue-next'
import ConfirmDialog from './ConfirmDialog.vue'
import ExpenseForm from './ExpenseForm.vue'
import { useConfectioneryStore } from '../stores/confectionery'
import { useAuthStore } from '../stores/auth'
import { useNotificationsStore } from '../stores/notifications'
import { errorMessage } from '../services/http'
import type { Expense, ExpenseStatus } from '../types'
import {
  currency,
  dateLabel,
  expenseCategoryLabel,
  packageQuantityLabel,
  roundMoney,
  unitCostLabel,
} from '../utils/format'

const store = useConfectioneryStore()
const auth = useAuthStore()
const notifications = useNotificationsStore()
type StatusFilter = 'all' | ExpenseStatus
const STATUS_FILTERS: [StatusFilter, string][] = [
  ['all', 'Todas'],
  ['posted', 'Lançadas'],
  ['scheduled', 'Agendadas'],
]
const statusFilter = ref<StatusFilter>('all')
/** Despesa em edição, `new` para cadastrar ou `null` com o formulário fechado. */
const formTarget = ref<Expense | 'new' | null>(null)
const toDelete = ref<Expense | null>(null)
const deleting = ref(false)
const postingId = ref<string | null>(null)
/** Só admin edita, lança antes da data e exclui despesas (regra da API). */
const canManage = computed(() => auth.isAdmin)
const sum = (list: Expense[]) =>
  roundMoney(list.reduce((total, expense) => total + expense.amount, 0))
const posted = computed(() => store.expenses.filter((expense) => expense.status === 'posted'))
const scheduled = computed(() => store.expenses.filter((expense) => expense.status === 'scheduled'))
const total = computed(() => sum(posted.value))
const recurringTotal = computed(() => sum(posted.value.filter((expense) => expense.recurring)))
const scheduledTotal = computed(() => sum(scheduled.value))
const visibleExpenses = computed(() =>
  store.expenses
    .filter((expense) => statusFilter.value === 'all' || expense.status === statusFilter.value)
    .sort((a, b) => b.date.localeCompare(a.date)),
)

/** Compra em uma linha: `4 × 5 kg a R$ 22,00 · Marca`. */
function packageLabel(expense: Expense): string {
  const { packageCount, packageSize, packageUnit, packagePrice, supplier } = expense
  if (!packageCount || !packageSize || !packageUnit || !packagePrice) return ''
  const size = packageQuantityLabel(packageSize, packageUnit)
  const text = `${packageCount} × ${size} a ${currency(packagePrice)}`
  return supplier ? `${text} · ${supplier}` : text
}

/** Total e custo da compra: `20 kg · R$ 4,40/kg`. */
function costLabel({ totalQuantity, quantityUnit, unitCost }: Expense): string {
  if (totalQuantity === null || !quantityUnit || unitCost === null) return ''
  return `${packageQuantityLabel(totalQuantity, quantityUnit)} · ${unitCostLabel(unitCost, quantityUnit)}`
}

function edit(expense: Expense) {
  formTarget.value = expense
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

/** Volta para "Todas" para a despesa salva não ficar escondida pelo filtro. */
function onSaved() {
  formTarget.value = null
  statusFilter.value = 'all'
}

async function postNow(expense: Expense) {
  postingId.value = expense.id
  try {
    await store.postExpenseNow(expense.id)
    // O formulário aberto desta despesa ficaria com a data antiga.
    if (formTarget.value !== 'new' && formTarget.value?.id === expense.id) formTarget.value = null
    notifications.success(`A despesa "${expense.description}" foi lançada com a data de hoje.`)
  } catch (error) {
    notifications.error(errorMessage(error))
  } finally {
    postingId.value = null
  }
}

async function confirmDelete() {
  if (!toDelete.value) return
  deleting.value = true
  try {
    await store.deleteExpense(toDelete.value.id)
    notifications.success(`A despesa "${toDelete.value.description}" foi excluída.`)
    if (formTarget.value !== 'new' && formTarget.value?.id === toDelete.value.id) {
      formTarget.value = null
    }
    toDelete.value = null
  } catch (error) {
    notifications.error(errorMessage(error))
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="page-heading">
    <div>
      <p class="eyebrow">CONTROLE FINANCEIRO</p>
      <h1>Despesas</h1>
      <p class="muted">Registre contas fixas e gastos variáveis da confeitaria.</p>
    </div>
    <button class="primary-btn" @click="formTarget = formTarget === 'new' ? null : 'new'">
      <Plus :size="18" /> Nova despesa
    </button>
  </div>
  <div class="summary-grid three">
    <article class="metric-card">
      <div class="metric-top">
        <span>Total lançado</span><span class="metric-icon peach"><ReceiptText :size="18" /></span>
      </div>
      <strong>{{ currency(total) }}</strong><small>Sem contar as despesas agendadas</small>
    </article>
    <article class="metric-card">
      <div class="metric-top">
        <span>Despesas recorrentes</span
        ><span class="metric-icon pink"><ReceiptText :size="18" /></span>
      </div>
      <strong>{{ currency(recurringTotal) }}</strong><small
        >Lançadas e marcadas como fixas/recorrentes</small
      >
    </article>
    <article class="metric-card">
      <div class="metric-top">
        <span>Despesas agendadas</span
        ><span class="metric-icon lilac"><CalendarClock :size="18" /></span>
      </div>
      <strong>{{ currency(scheduledTotal) }}</strong><small
        >{{ scheduled.length }} despesa(s) com data futura</small
      >
    </article>
  </div>
  <ExpenseForm
    v-if="formTarget"
    :key="formTarget === 'new' ? 'new' : formTarget.id"
    :expense="formTarget === 'new' ? null : formTarget"
    @close="formTarget = null"
    @saved="onSaved"
  />
  <section class="panel table-panel">
    <div class="panel-heading wrap-heading">
      <div>
        <h2>Histórico de despesas</h2>
        <p class="muted">Lançamentos da empresa, dos mais recentes para os mais antigos.</p>
      </div>
      <div class="period-switch" role="group" aria-label="Situação das despesas">
        <button
          v-for="[value, label] in STATUS_FILTERS"
          :key="value"
          type="button"
          :class="{ selected: statusFilter === value }"
          :aria-pressed="statusFilter === value"
          @click="statusFilter = value"
        >
          {{ label }}
        </button>
      </div>
    </div>
    <div v-if="store.expensesStatus === 'loading'" class="empty-state">
      <strong>Carregando despesas...</strong>
    </div>
    <div v-else-if="store.expensesStatus === 'error'" class="empty-state">
      <strong>Não foi possível carregar as despesas</strong>
      <p>{{ store.expensesError }}</p>
      <button class="small-btn" @click="store.loadExpenses()">
        <RefreshCw :size="14" /> Tentar de novo
      </button>
    </div>
    <div v-else-if="visibleExpenses.length" class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Item ou descrição</th>
            <th>Categoria</th>
            <th>Data</th>
            <th>Situação</th>
            <th>Tipo</th>
            <th>Valor</th>
            <th v-if="canManage">Ações</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="expense in visibleExpenses" :key="expense.id">
            <td>
              <strong>{{ expense.description }}</strong>
              <template v-if="expense.item">
                <span class="table-sub">{{ packageLabel(expense) }}</span>
                <span class="table-sub">{{ costLabel(expense) }}</span>
              </template>
            </td>
            <td>{{ expenseCategoryLabel(expense.category) }}</td>
            <td>{{ dateLabel(expense.date) }}</td>
            <td>
              <span class="status" :class="{ scheduled: expense.status === 'scheduled' }">{{
                expense.status === 'scheduled' ? 'Agendada' : 'Lançada'
              }}</span>
            </td>
            <td>
              <span class="status" :class="{ recurring: expense.recurring }">{{
                expense.recurring ? 'Recorrente' : 'Variável'
              }}</span>
            </td>
            <td class="table-money">{{ currency(expense.amount) }}</td>
            <td v-if="canManage">
              <div class="action-buttons">
                <button
                  v-if="expense.status === 'scheduled'"
                  class="small-btn"
                  :disabled="postingId !== null"
                  @click="postNow(expense)"
                >
                  <CircleCheck :size="14" /> Lançar agora
                </button>
                <button
                  class="icon-btn"
                  title="Editar"
                  :aria-label="`Editar ${expense.description}`"
                  @click="edit(expense)"
                >
                  <Pencil :size="16" />
                </button>
                <button
                  class="icon-btn danger"
                  title="Excluir"
                  :aria-label="`Excluir ${expense.description}`"
                  @click="toDelete = expense"
                >
                  <Trash2 :size="16" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty-state">
      <p>
        {{
          store.expenses.length ? 'Nenhuma despesa nesta situação.' : 'Nenhuma despesa cadastrada.'
        }}
      </p>
    </div>
  </section>
  <ConfirmDialog
    :open="toDelete !== null"
    title="Excluir despesa"
    :message="`A despesa “${toDelete?.description ?? ''}” será excluída definitivamente.`"
    confirm-label="Excluir"
    danger
    :busy="deleting"
    @confirm="confirmDelete"
    @cancel="toDelete = null"
  />
</template>
