<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Minus, Plus, Printer, RefreshCw, Search, Tags } from 'lucide-vue-next'
import ConfirmDialog from './ConfirmDialog.vue'
import LabelPreview from './LabelPreview.vue'
import PrintSummaryDialog from './PrintSummaryDialog.vue'
import { useConfectioneryStore } from '../stores/confectionery'
import {
  CONFIRM_LABELS_ABOVE,
  MAX_LABEL_PRODUCTS,
  MAX_LABELS_PER_PRINT,
  MAX_LABELS_PER_PRODUCT,
  useLabelsStore,
} from '../stores/labels'
import { useNotificationsStore } from '../stores/notifications'
import { currency } from '../utils/format'
import { loadLabelFont } from '../utils/label-font'
import type { LabelLayout, PrintSummaryItem, Product } from '../types'

/** Espera depois da última mudança na seleção antes de buscar layouts que faltam. */
const LAYOUT_DEBOUNCE_MS = 400
const PRINT_CLASS = 'printing-labels'

interface PrintJob {
  productId: string
  name: string
  quantity: number
  layout: LabelLayout
}

const store = useConfectioneryStore()
const labels = useLabelsStore()
const notifications = useNotificationsStore()

const search = ref('')
const confirmOpen = ref(false)
const printJobs = ref<PrintJob[]>([])
const printing = ref(false)
const summaryOpen = ref(false)
const summaryItems = ref<PrintSummaryItem[]>([])
const printedAt = ref<Date | null>(null)

const filtered = computed(() => {
  const term = search.value.trim().toLowerCase()
  if (!term) return store.activeProducts
  return store.activeProducts.filter(
    (product) => product.name.toLowerCase().includes(term) || product.barcode.includes(term),
  )
})

/** Produtos escolhidos, na ordem em que entraram na seleção. */
const lines = computed(() => {
  const byId = new Map(store.activeProducts.map((product) => [product.id, product]))
  return labels.selectedIds
    .map((id) => byId.get(id))
    .filter((product): product is Product => product !== undefined)
    .map((product) => ({
      product,
      quantity: labels.quantityOf(product.id),
      layout: labels.layoutOf(product),
      failure: labels.failureOf(product),
    }))
})

const total = computed(() => lines.value.reduce((sum, line) => sum + line.quantity, 0))
const waitingLayouts = computed(() => lines.value.some((line) => !line.layout && !line.failure))

const blockReason = computed(() => {
  if (total.value === 0) return 'Escolha pelo menos uma etiqueta.'
  if (total.value > MAX_LABELS_PER_PRINT)
    return `Imprima no máximo ${MAX_LABELS_PER_PRINT} etiquetas de cada vez. Agora são ${total.value}.`
  if (lines.value.some((line) => line.failure))
    return 'Há produtos com erro na prévia. Tente de novo ou tire-os da lista.'
  if (waitingLayouts.value) return 'Aguarde a prévia de todas as etiquetas.'
  return null
})

// Busca os layouts que faltam quando a seleção muda. Mudar só a quantidade não gera
// requisição: o store devolve do cache tudo que já foi buscado nesta sessão.
let debounce: ReturnType<typeof setTimeout> | undefined
watch(
  () => lines.value.map((line) => line.product),
  (products) => {
    clearTimeout(debounce)
    debounce = setTimeout(() => void labels.ensureLayouts(products), LAYOUT_DEBOUNCE_MS)
  },
  { immediate: true },
)

// Produto desativado ou apagado sai da seleção (só depois que a lista de produtos carregou).
watch(
  () => [store.productsStatus, store.activeProducts] as const,
  ([status, active]) => {
    if (status !== 'ready') return
    const activeIds = new Set(active.map((product) => product.id))
    labels.selectedIds.filter((id) => !activeIds.has(id)).forEach((id) => labels.remove(id))
  },
  { immediate: true },
)

function setQuantity(product: Product, quantity: number) {
  if (quantity > MAX_LABELS_PER_PRODUCT)
    notifications.error(`Imprima no máximo ${MAX_LABELS_PER_PRODUCT} etiquetas por produto.`)
  if (!labels.setQuantity(product.id, quantity))
    notifications.error(`Escolha no máximo ${MAX_LABEL_PRODUCTS} produtos de cada vez.`)
}

function onQuantityInput(product: Product, event: Event) {
  const input = event.target as HTMLInputElement
  setQuantity(product, Number(input.value))
  input.value = String(labels.quantityOf(product.id))
}

function requestPrint() {
  if (blockReason.value) return
  if (total.value > CONFIRM_LABELS_ABOVE) confirmOpen.value = true
  else void startPrint(currentJobs())
}

function currentJobs(): PrintJob[] {
  return lines.value.flatMap((line) =>
    line.layout
      ? [
          {
            productId: line.product.id,
            name: line.product.name,
            quantity: line.quantity,
            layout: line.layout,
          },
        ]
      : [],
  )
}

/** Monta as cópias só durante a impressão e abre a janela de impressão do navegador. */
async function startPrint(jobs: PrintJob[]) {
  confirmOpen.value = false
  summaryOpen.value = false
  printJobs.value = jobs
  printing.value = true
  await loadLabelFont()
  await nextTick()
  document.body.classList.add(PRINT_CLASS)
  window.addEventListener('afterprint', afterPrint, { once: true })
  window.print()
}

function afterPrint() {
  document.body.classList.remove(PRINT_CLASS)
  printing.value = false
  summaryItems.value = printJobs.value.map((job) => ({ name: job.name, quantity: job.quantity }))
  printedAt.value = new Date()
  summaryOpen.value = true
}

function reprint() {
  void startPrint(printJobs.value)
}

function finishPrint() {
  summaryOpen.value = false
  printJobs.value = []
  labels.clearSelection()
  notifications.success('Impressão concluída.')
}

function closeSummary() {
  summaryOpen.value = false
  printJobs.value = []
}

onBeforeUnmount(() => {
  clearTimeout(debounce)
  window.removeEventListener('afterprint', afterPrint)
  document.body.classList.remove(PRINT_CLASS)
})
</script>

<template>
  <div class="page-heading">
    <div>
      <p class="eyebrow">IMPRESSORA VIRTUAL</p>
      <h1>Etiquetas</h1>
      <p class="muted">
        Escolha os produtos e quantas etiquetas de cada um. A prévia mostra a etiqueta de 50 × 30 mm
        como ela sai na impressora.
      </p>
    </div>
  </div>
  <div class="labels-layout">
    <section class="panel table-panel">
      <div class="panel-heading">
        <label class="search-box"
          ><Search :size="18" /><input v-model="search" placeholder="Buscar por nome ou código..."
        /></label>
        <span class="muted">{{ store.activeProducts.length }} produto(s) ativo(s)</span>
      </div>
      <div v-if="store.productsStatus === 'loading'" class="empty-state">
        <strong>Carregando produtos...</strong>
      </div>
      <div v-else-if="store.productsStatus === 'error'" class="empty-state">
        <strong>Não foi possível carregar os produtos</strong>
        <p>{{ store.productsError }}</p>
        <button class="small-btn" @click="store.loadProducts()">
          <RefreshCw :size="14" /> Tentar de novo
        </button>
      </div>
      <div v-else-if="filtered.length" class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Produto</th>
              <th>Preço</th>
              <th>Etiquetas</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="product in filtered"
              :key="product.id"
              :class="{ 'label-row-selected': labels.quantityOf(product.id) > 0 }"
            >
              <td>
                <strong>{{ product.name }}</strong><small class="table-sub">{{
                  product.barcode
                }}</small>
              </td>
              <td>{{ currency(product.price) }}</td>
              <td>
                <div class="qty-stepper">
                  <button
                    class="icon-btn"
                    type="button"
                    title="Uma etiqueta a menos"
                    :disabled="labels.quantityOf(product.id) === 0"
                    @click="setQuantity(product, labels.quantityOf(product.id) - 1)"
                  >
                    <Minus :size="14" /></button
                  ><input
                    type="number"
                    min="0"
                    :max="MAX_LABELS_PER_PRODUCT"
                    step="1"
                    :value="labels.quantityOf(product.id)"
                    :aria-label="`Etiquetas de ${product.name}`"
                    @change="onQuantityInput(product, $event)"
                  /><button
                    class="icon-btn"
                    type="button"
                    title="Uma etiqueta a mais"
                    :disabled="labels.quantityOf(product.id) >= MAX_LABELS_PER_PRODUCT"
                    @click="setQuantity(product, labels.quantityOf(product.id) + 1)"
                  >
                    <Plus :size="14" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="empty-state">
        <div class="empty-icon"><Tags /></div>
        <strong>Nenhum produto ativo encontrado</strong>
        <p>Só produtos ativos podem ter etiquetas impressas.</p>
      </div>
    </section>

    <aside class="panel labels-preview-panel">
      <div class="panel-heading">
        <h2>Prévia</h2>
        <span class="soft-tag">50 × 30 mm</span>
      </div>
      <div v-if="!lines.length" class="empty-state compact">
        <div class="empty-icon"><Tags /></div>
        <strong>Nenhuma etiqueta escolhida</strong>
        <p>Use o + ao lado do produto ou o botão de etiqueta na lista de Produtos.</p>
      </div>
      <div v-else class="label-preview-list">
        <div v-for="line in lines" :key="line.product.id" class="label-preview-item">
          <LabelPreview
            v-if="line.layout"
            :layout="line.layout"
            :label="`Etiqueta de ${line.product.name}`"
          />
          <div v-else-if="line.failure" class="label-preview-placeholder error">
            <span>{{ line.failure }}</span>
            <button class="small-btn" type="button" @click="labels.retry(line.product.id)">
              <RefreshCw :size="14" /> Tentar de novo
            </button>
          </div>
          <div v-else class="label-preview-placeholder">Gerando prévia...</div>
          <div class="label-caption">
            <span>{{ line.product.name }}</span><strong>× {{ line.quantity }}</strong>
          </div>
        </div>
      </div>
      <div class="labels-total">
        <span>Total</span>
        <strong :class="{ 'warning-text': total > MAX_LABELS_PER_PRINT }"
          >{{ total }} {{ total === 1 ? 'etiqueta' : 'etiquetas' }}</strong
        >
      </div>
      <p v-if="blockReason && total > 0" class="helper-text">{{ blockReason }}</p>
      <p class="helper-text print-hint">
        Na janela de impressão, escolha a impressora de etiquetas, deixe <strong>Cópias: 1</strong>,
        escala 100% e margens "Nenhuma". A quantidade é definida aqui.
      </p>
      <div class="form-actions">
        <button
          class="secondary-btn"
          type="button"
          :disabled="!lines.length || printing"
          @click="labels.clearSelection()"
        >
          Limpar
        </button>
        <button
          class="primary-btn"
          type="button"
          :disabled="blockReason !== null || printing"
          :title="blockReason ?? undefined"
          @click="requestPrint"
        >
          <Printer :size="16" /> {{ printing ? 'Preparando...' : 'Imprimir' }}
        </button>
      </div>
    </aside>
  </div>

  <ConfirmDialog
    :open="confirmOpen"
    title="Imprimir etiquetas"
    :message="`Você vai imprimir ${total} etiquetas. Confirmar?`"
    confirm-label="Imprimir"
    @confirm="startPrint(currentJobs())"
    @cancel="confirmOpen = false"
  />
  <PrintSummaryDialog
    :open="summaryOpen"
    :items="summaryItems"
    :printed-at="printedAt"
    @done="finishPrint"
    @reprint="reprint"
    @close="closeSummary"
  />

  <Teleport to="body">
    <div v-if="printing" class="print-sheet" aria-hidden="true">
      <template v-for="job in printJobs" :key="job.productId">
        <div v-for="copy in job.quantity" :key="copy" class="print-label">
          <LabelPreview :layout="job.layout" :label="job.name" />
        </div>
      </template>
    </div>
  </Teleport>
</template>
