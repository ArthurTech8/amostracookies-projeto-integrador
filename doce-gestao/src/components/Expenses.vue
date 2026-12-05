<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Plus, Trash2, ReceiptText, RefreshCw } from 'lucide-vue-next'
import ConfirmDialog from './ConfirmDialog.vue'
import { useConfectioneryStore } from '../stores/confectionery'
import { useAuthStore } from '../stores/auth'
import { useNotificationsStore } from '../stores/notifications'
import { errorMessage } from '../services/http'
import type { Expense, ExpenseCategory, ExpenseInput } from '../types'
import {
  EXPENSE_CATEGORY_LABELS,
  currency,
  dateLabel,
  expenseCategoryLabel,
  todayISO,
} from '../utils/format'

const store = useConfectioneryStore()
const auth = useAuthStore()
const notifications = useNotificationsStore()
const emptyForm = (): ExpenseInput => ({
  description: '',
  category: 'fixed_bills',
  amount: 0,
  date: todayISO(),
  recurring: false,
})
const form = reactive<ExpenseInput>(emptyForm())
const categories = Object.entries(EXPENSE_CATEGORY_LABELS) as [ExpenseCategory, string][]
const showForm = ref(false)
const saving = ref(false)
const toDelete = ref<Expense | null>(null)
const deleting = ref(false)
/** Só admin exclui despesas (regra da API). */
const canDelete = computed(() => auth.user?.role === 'admin')
const total = computed(() => store.expenses.reduce((sum, expense) => sum + expense.amount, 0))
const recurringTotal = computed(() =>
  store.expenses
    .filter((expense) => expense.recurring)
    .reduce((sum, expense) => sum + expense.amount, 0),
)
const sortedExpenses = computed(() =>
  [...store.expenses].sort((a, b) => b.date.localeCompare(a.date)),
)

async function submit() {
  if (!form.description.trim() || form.amount <= 0 || !form.date) return
  saving.value = true
  try {
    await store.saveExpense({ ...form, description: form.description.trim() })
    notifications.success('Despesa registrada.')
    Object.assign(form, emptyForm())
    showForm.value = false
  } catch (error) {
    notifications.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

async function confirmDelete() {
  if (!toDelete.value) return
  deleting.value = true
  try {
    await store.deleteExpense(toDelete.value.id)
    notifications.success(`A despesa "${toDelete.value.description}" foi excluída.`)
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
    <button class="primary-btn" @click="showForm = !showForm">
      <Plus :size="18" /> Nova despesa
    </button>
  </div>
  <div class="summary-grid two">
    <article class="metric-card">
      <div class="metric-top">
        <span>Total cadastrado</span
        ><span class="metric-icon peach"><ReceiptText :size="18" /></span>
      </div>
      <strong>{{ currency(total) }}</strong><small>Soma dos lançamentos registrados</small>
    </article>
    <article class="metric-card">
      <div class="metric-top">
        <span>Despesas recorrentes</span
        ><span class="metric-icon pink"><ReceiptText :size="18" /></span>
      </div>
      <strong>{{ currency(recurringTotal) }}</strong><small
        >Contas marcadas como fixas/recorrentes</small
      >
    </article>
  </div>
  <form v-if="showForm" class="panel inline-form" @submit.prevent="submit">
    <div class="panel-heading">
      <div>
        <h2>Adicionar despesa</h2>
        <p class="muted">Informe os dados do gasto.</p>
      </div>
    </div>
    <div class="form-grid">
      <label class="field span-2"
        >Descrição *<input
          v-model="form.description"
          required
          maxlength="120"
          placeholder="Ex.: Compra de embalagens" /></label
      ><label class="field"
        >Categoria<select v-model="form.category">
          <option v-for="[value, label] in categories" :key="value" :value="value">
            {{ label }}
          </option>
        </select></label
      ><label class="field"
        >Valor (R$) *<input
          v-model.number="form.amount"
          type="number"
          min="0.01"
          step="0.01"
          required /></label
      ><label class="field">Data *<input v-model="form.date" type="date" required /></label
      ><label class="check-field align-end"
        ><input v-model="form.recurring" type="checkbox" /> Despesa fixa/recorrente</label
      >
    </div>
    <div class="form-actions">
      <button type="button" class="secondary-btn" :disabled="saving" @click="showForm = false">
        Cancelar</button
      ><button class="primary-btn" type="submit" :disabled="saving">
        {{ saving ? 'Salvando...' : 'Salvar despesa' }}
      </button>
    </div>
  </form>
  <section class="panel table-panel">
    <div class="panel-heading">
      <div>
        <h2>Histórico de despesas</h2>
        <p class="muted">Lançamentos da empresa, dos mais recentes para os mais antigos.</p>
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
    <div v-else-if="sortedExpenses.length" class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Descrição</th>
            <th>Categoria</th>
            <th>Data</th>
            <th>Tipo</th>
            <th>Valor</th>
            <th v-if="canDelete">Ação</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="expense in sortedExpenses" :key="expense.id">
            <td>
              <strong>{{ expense.description }}</strong>
            </td>
            <td>{{ expenseCategoryLabel(expense.category) }}</td>
            <td>{{ dateLabel(expense.date) }}</td>
            <td>
              <span class="status" :class="{ recurring: expense.recurring }">{{
                expense.recurring ? 'Recorrente' : 'Variável'
              }}</span>
            </td>
            <td class="table-money">{{ currency(expense.amount) }}</td>
            <td v-if="canDelete">
              <button class="icon-btn danger" title="Excluir" @click="toDelete = expense">
                <Trash2 :size="16" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty-state"><p>Nenhuma despesa cadastrada.</p></div>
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
