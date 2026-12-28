<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { CalendarClock, Plus } from 'lucide-vue-next'
import { useConfectioneryStore } from '../stores/confectionery'
import { useNotificationsStore } from '../stores/notifications'
import { errorMessage } from '../services/http'
import type {
  BaseUnit,
  Expense,
  ExpenseCategory,
  ExpenseInput,
  ExpenseItem,
  PackageUnit,
} from '../types'
import {
  BASE_UNIT_LABELS,
  EXPENSE_CATEGORY_LABELS,
  PACKAGE_UNITS,
  PACKAGE_UNIT_LABELS,
  currency,
  dateLabel,
  isItemCategory,
  packagePreview,
  packageQuantityLabel,
  todayInSaoPaulo,
  unitCostLabel,
} from '../utils/format'

/** Sem `expense`, cadastra; com ela, edita. */
const props = defineProps<{ expense: Expense | null }>()
const emit = defineEmits<{ close: []; saved: [] }>()

const store = useConfectioneryStore()
const notifications = useNotificationsStore()
const categories = Object.entries(EXPENSE_CATEGORY_LABELS) as [ExpenseCategory, string][]
const baseUnits = Object.entries(BASE_UNIT_LABELS) as [BaseUnit, string][]

const original = props.expense
/** Campo numérico vazio fica como texto vazio (`v-model.number`). */
const form = reactive({
  category: (original?.category ?? '') as ExpenseCategory | '',
  description: original?.description ?? '',
  amount: (original?.amount ?? '') as number | '',
  date: original?.date ?? todayInSaoPaulo(),
  recurring: original?.recurring ?? false,
  itemId: original?.item?.id ?? '',
  packageCount: (original?.packageCount ?? '') as number | '',
  packageSize: (original?.packageSize ?? '') as number | '',
  packageUnit: (original?.packageUnit ?? '') as PackageUnit | '',
  packagePrice: (original?.packagePrice ?? '') as number | '',
  supplier: original?.supplier ?? '',
})
const saving = ref(false)
const newItem = reactive({ open: false, saving: false, name: '', baseUnit: 'g' as BaseUnit })

const usesItem = computed(() => isItemCategory(form.category))
/** Compra registrada antes do cadastro de itens: pode ser salva sem escolher um. */
const itemIsOptional = computed(
  () => original !== null && isItemCategory(original.category) && !original.item,
)
const showsPackage = computed(() => usesItem.value && !(itemIsOptional.value && !form.itemId))
/** A lista pode ainda não ter chegado: o item da própria despesa já serve. */
const items = computed(() => {
  const own = original?.item
  if (!own || store.expenseItems.some((item) => item.id === own.id)) return store.expenseItems
  return [own, ...store.expenseItems]
})
const selectedItem = computed<ExpenseItem | null>(
  () => items.value.find((item) => item.id === form.itemId) ?? null,
)
const packageUnits = computed(() =>
  selectedItem.value ? PACKAGE_UNITS[selectedItem.value.baseUnit] : [],
)
watch(packageUnits, (units) => {
  if (!form.packageUnit || !units.includes(form.packageUnit)) form.packageUnit = units[0] ?? ''
})

const preview = computed(() => {
  const { packageCount, packageSize, packageUnit, packagePrice } = form
  if (!packageCount || !packageSize || !packageUnit || !packagePrice) return null
  if (packageCount < 0 || packageSize < 0.001 || packagePrice < 0) return null
  return packagePreview(packageCount, packageSize, packageUnit, packagePrice)
})

const isScheduled = computed(() => form.date > todayInSaoPaulo())
const submitLabel = computed(() => {
  if (saving.value) return 'Salvando...'
  if (isScheduled.value) return 'Agendar despesa'
  return original ? 'Salvar alterações' : 'Salvar despesa'
})

onMounted(async () => {
  try {
    await store.loadExpenseItems()
  } catch (error) {
    notifications.error(errorMessage(error))
  }
})

async function saveItem() {
  if (!newItem.name.trim()) {
    notifications.error('Informe o nome do item.')
    return
  }
  newItem.saving = true
  try {
    const item = await store.createExpenseItem({ name: newItem.name, baseUnit: newItem.baseUnit })
    form.itemId = item.id
    Object.assign(newItem, { open: false, name: '', baseUnit: 'g' })
    notifications.success(`O item "${item.name}" foi cadastrado.`)
  } catch (error) {
    notifications.error(errorMessage(error))
  } finally {
    newItem.saving = false
  }
}

/** Dados para a API ou a mensagem do que falta preencher. */
function buildInput(): ExpenseInput | string {
  const { category, date, recurring } = form
  if (!category) return 'Selecione a categoria.'
  if (!date) return 'Informe a data da despesa.'
  const base = { category, date, recurring }
  if (!showsPackage.value) {
    const description = form.description.trim()
    if (!description) return 'Informe a descrição da despesa.'
    if (!form.amount || form.amount <= 0) return 'O valor da despesa deve ser maior que zero.'
    return { ...base, description, amount: form.amount }
  }
  const { itemId, packageCount, packageSize, packageUnit, packagePrice } = form
  if (!itemId) return 'Selecione o item da compra.'
  if (!packageCount || packageCount <= 0) return 'A quantidade de pacotes deve ser maior que zero.'
  if (!packageSize || packageSize <= 0) return 'O tamanho do pacote deve ser maior que zero.'
  if (!packageUnit) return 'Selecione a unidade do pacote.'
  if (!packagePrice || packagePrice <= 0) return 'O valor por pacote deve ser maior que zero.'
  const supplier = form.supplier.trim()
  return { ...base, itemId, packageCount, packageSize, packageUnit, packagePrice, supplier }
}

async function submit() {
  const input = buildInput()
  if (typeof input === 'string') {
    notifications.error(input)
    return
  }
  saving.value = true
  try {
    await store.saveExpense(input, original?.id)
    if (isScheduled.value) {
      notifications.success(`Despesa agendada para ${dateLabel(input.date)}.`)
    } else {
      notifications.success(original ? 'Despesa atualizada.' : 'Despesa registrada.')
    }
    emit('saved')
  } catch (error) {
    notifications.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form class="panel inline-form" @submit.prevent="submit">
    <div class="panel-heading">
      <div>
        <h2>{{ original ? 'Editar despesa' : 'Adicionar despesa' }}</h2>
        <p class="muted">
          {{ usesItem ? 'Informe o item e os pacotes comprados.' : 'Informe os dados do gasto.' }}
        </p>
      </div>
    </div>
    <div class="form-grid">
      <label class="field"
        >Categoria *<select v-model="form.category" required>
          <option value="" disabled>Selecione...</option>
          <option v-for="[value, label] in categories" :key="value" :value="value">
            {{ label }}
          </option>
        </select></label
      ><label class="field">Data *<input v-model="form.date" type="date" required /></label>

      <template v-if="usesItem">
        <div class="field span-2">
          <label for="expense-item">{{ itemIsOptional ? 'Item' : 'Item *' }}</label>
          <div class="field-with-action">
            <select id="expense-item" v-model="form.itemId" :required="!itemIsOptional">
              <option value="" :disabled="!itemIsOptional">
                {{ itemIsOptional ? 'Sem item (lançamento antigo)' : 'Selecione...' }}
              </option>
              <option v-for="item in items" :key="item.id" :value="item.id">{{ item.name }}</option>
            </select>
            <button type="button" class="small-btn" @click="newItem.open = !newItem.open">
              <Plus :size="14" /> Novo item
            </button>
          </div>
        </div>
        <div v-if="newItem.open" class="new-item-box span-2">
          <label class="field"
            >Nome do novo item<input
              v-model="newItem.name"
              maxlength="80"
              placeholder="Ex.: Açúcar refinado"
              @keydown.enter.prevent="saveItem" /></label
          ><label class="field"
            >Medido em<select v-model="newItem.baseUnit">
              <option v-for="[value, label] in baseUnits" :key="value" :value="value">
                {{ label }}
              </option>
            </select></label
          ><button type="button" class="secondary-btn" :disabled="newItem.saving" @click="saveItem">
            {{ newItem.saving ? 'Salvando...' : 'Cadastrar item' }}
          </button>
        </div>
      </template>

      <template v-if="showsPackage">
        <label class="field"
          >Quantidade de pacotes *<input
            v-model.number="form.packageCount"
            type="number"
            min="1"
            step="1"
            required
            placeholder="Ex.: 4" /></label
        ><label class="field"
          >Valor por pacote (R$) *<input
            v-model.number="form.packagePrice"
            type="number"
            min="0.01"
            step="0.01"
            required
            placeholder="Ex.: 22,00" /></label
        ><label class="field"
          >Tamanho do pacote *<input
            v-model.number="form.packageSize"
            type="number"
            :min="form.packageUnit === 'un' ? 1 : 0.001"
            :step="form.packageUnit === 'un' ? 1 : 0.001"
            required
            placeholder="Ex.: 5" /></label
        ><label class="field"
          >Unidade *<select v-model="form.packageUnit" required :disabled="!selectedItem">
            <option v-if="!selectedItem" value="">Escolha o item primeiro</option>
            <option v-for="unit in packageUnits" :key="unit" :value="unit">
              {{ PACKAGE_UNIT_LABELS[unit] }}
            </option>
          </select></label
        ><label class="field"
          >Fornecedor/marca<input
            v-model="form.supplier"
            maxlength="80"
            placeholder="Opcional" /></label
        ><label class="field"
          >Total (R$)<input
            :value="preview ? currency(preview.total) : ''"
            readonly
            tabindex="-1"
            placeholder="Calculado automaticamente"
        /></label>
        <div v-if="preview" class="margin-preview span-2">
          <div>
            <small>Quantidade total</small>
            <strong>{{ packageQuantityLabel(preview.totalQuantity, preview.quantityUnit) }}</strong>
          </div>
          <div>
            <small>Custo por {{ PACKAGE_UNIT_LABELS[preview.quantityUnit] }}</small>
            <strong>{{ unitCostLabel(preview.unitCost, preview.quantityUnit) }}</strong>
          </div>
        </div>
      </template>
      <template v-else>
        <label class="field"
          >Descrição *<input
            v-model="form.description"
            required
            maxlength="120"
            placeholder="Ex.: Conta de energia" /></label
        ><label class="field"
          >Valor (R$) *<input
            v-model.number="form.amount"
            type="number"
            min="0.01"
            step="0.01"
            required
            placeholder="0,00"
        /></label>
      </template>

      <label class="check-field"
        ><input v-model="form.recurring" type="checkbox" /> Despesa fixa/recorrente</label
      >
      <p v-if="isScheduled" class="schedule-hint span-2" role="status">
        <CalendarClock :size="15" /> Será lançada em {{ dateLabel(form.date) }}
      </p>
    </div>
    <div class="form-actions">
      <button type="button" class="secondary-btn" :disabled="saving" @click="emit('close')">
        Cancelar</button
      ><button class="primary-btn" type="submit" :disabled="saving">{{ submitLabel }}</button>
    </div>
  </form>
</template>
