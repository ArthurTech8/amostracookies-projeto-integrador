<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Plus, RefreshCw, ShoppingCart, Trash2 } from 'lucide-vue-next'
import ConfirmDialog from './ConfirmDialog.vue'
import { useConfectioneryStore } from '../stores/confectionery'
import { useAuthStore } from '../stores/auth'
import { useNotificationsStore } from '../stores/notifications'
import { errorMessage } from '../services/http'
import {
  currency,
  dateLabel,
  isValidQuantity,
  lineTotal,
  priceLabel,
  quantityLabel,
  quantityStep,
  roundQuantity,
  saleItemLabel,
  todayISO,
} from '../utils/format'
import type { Sale, SaleItem } from '../types'

const store = useConfectioneryStore()
const auth = useAuthStore()
const notifications = useNotificationsStore()
const selectedId = ref('')
const quantity = ref(1)
const selectedUnit = computed(
  () => store.products.find((item) => item.id === selectedId.value)?.measureUnit ?? 'unit',
)
const cart = ref<SaleItem[]>([])
const form = reactive({ discount: 0, paymentMethod: 'pix', date: todayISO() })
const error = ref('')
const saving = ref(false)
const toDelete = ref<Sale | null>(null)
const deleting = ref(false)
/** Só admin exclui vendas (regra da API). */
const canDelete = computed(() => auth.isAdmin)
const sortedSales = computed(() => [...store.sales].sort((a, b) => b.date.localeCompare(a.date)))
const subtotal = computed(() =>
  cart.value.reduce((sum, item) => sum + lineTotal(item.unitPrice, item.quantity), 0),
)
const total = computed(() => Math.max(0, subtotal.value - form.discount))
const available = computed(() => store.activeProducts.filter((product) => product.stock > 0))
function addItem() {
  error.value = ''
  const product = store.products.find((item) => item.id === selectedId.value)
  if (
    !product ||
    !isValidQuantity(quantity.value, product.measureUnit) ||
    quantity.value <= 0 ||
    quantity.value > product.stock
  ) {
    error.value = 'Confira o produto, a quantidade e o estoque disponível.'
    return
  }
  const existing = cart.value.find((item) => item.productId === product.id)
  if (existing) {
    const newQuantity = roundQuantity(existing.quantity + quantity.value)
    if (newQuantity > product.stock) {
      error.value = 'A quantidade no carrinho ultrapassa o estoque disponível.'
      return
    }
    existing.quantity = newQuantity
  } else {
    cart.value.push({
      productId: product.id,
      productName: product.name,
      measureUnit: product.measureUnit,
      quantity: quantity.value,
      unitPrice: product.price,
      unitCost: product.cost,
    })
  }
  quantity.value = 1
}
async function finishSale() {
  error.value = ''
  saving.value = true
  try {
    await store.registerSale({
      items: cart.value.map((item) => ({ productId: item.productId, quantity: item.quantity })),
      discount: form.discount,
      paymentMethod: form.paymentMethod,
      date: form.date,
    })
    cart.value = []
    form.discount = 0
    form.date = todayISO()
    notifications.success('Venda registrada! O estoque foi atualizado.')
  } catch (err) {
    error.value = errorMessage(err)
  } finally {
    saving.value = false
  }
}

async function confirmDelete() {
  if (!toDelete.value) return
  deleting.value = true
  try {
    await store.deleteSale(toDelete.value.id)
    notifications.success('Venda excluída. O estoque dos produtos foi devolvido.')
    toDelete.value = null
  } catch (err) {
    notifications.error(errorMessage(err))
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="page-heading">
    <div>
      <p class="eyebrow">MOVIMENTAÇÃO DA LOJA</p>
      <h1>Vendas</h1>
      <p class="muted">Monte a venda, escolha o pagamento e registre a saída do estoque.</p>
    </div>
  </div>
  <div class="sales-layout">
    <section class="panel sale-builder">
      <div class="panel-heading">
        <div>
          <h2><ShoppingCart :size="19" /> Nova venda</h2>
          <p class="muted">Adicione os produtos vendidos.</p>
        </div>
      </div>
      <div class="add-product-row">
        <label class="field grow"
          >Produto<select v-model="selectedId">
            <option value="" disabled>Selecione um produto</option>
            <option v-for="product in available" :key="product.id" :value="product.id">
              {{ product.name }} · {{ quantityLabel(product.stock, product.measureUnit) }} em
              estoque
            </option>
          </select></label
        ><label class="field qty-field"
          >{{ selectedUnit === 'kg' ? 'Peso (kg)' : 'Qtd.'
          }}<input
            v-model.number="quantity"
            type="number"
            :min="quantityStep(selectedUnit)"
            :step="quantityStep(selectedUnit)" /></label
        ><button class="small-btn add-cart" @click="addItem"><Plus :size="17" /> Adicionar</button>
      </div>
      <div v-if="!available.length" class="notice">
        Nenhum produto com estoque disponível. Cadastre um produto ou adicione estoque antes de
        vender.
      </div>
      <div v-if="error" class="error-message">{{ error }}</div>
      <div v-if="cart.length" class="cart-list">
        <div v-for="item in cart" :key="item.productId" class="cart-row">
          <div>
            <strong>{{ item.productName }}</strong><small
              >{{ quantityLabel(item.quantity, item.measureUnit) }} ×
              {{ priceLabel(item.unitPrice, item.measureUnit) }}</small
            >
          </div>
          <strong>{{ currency(lineTotal(item.unitPrice, item.quantity)) }}</strong><button
            class="icon-btn danger"
            @click="cart = cart.filter((i) => i.productId !== item.productId)"
          >
            <Trash2 :size="15" />
          </button>
        </div>
      </div>
      <div v-else class="empty-cart">Os itens adicionados aparecerão aqui.</div>
      <div class="form-grid sale-fields">
        <label class="field">Data da venda<input v-model="form.date" type="date" /></label
        ><label class="field"
          >Forma de pagamento<select v-model="form.paymentMethod">
            <option value="pix">Pix</option>
            <option value="cash">Dinheiro</option>
            <option value="debit_card">Cartão de débito</option>
            <option value="credit_card">Cartão de crédito</option>
            <option value="transfer">Transferência</option>
            <option value="other">Outro</option>
          </select></label
        ><label class="field"
          >Desconto (R$)<input
            v-model.number="form.discount"
            type="number"
            min="0"
            :max="subtotal"
            step="0.01"
        /></label>
      </div>
      <div class="sale-total">
        <div>
          <span>Subtotal</span><strong>{{ currency(subtotal) }}</strong>
        </div>
        <div>
          <span>Desconto</span><strong>{{ currency(form.discount) }}</strong>
        </div>
        <div class="grand-total">
          <span>Total da venda</span><strong>{{ currency(total) }}</strong>
        </div>
      </div>
      <button
        class="primary-btn full-btn"
        :disabled="saving || !cart.length || form.discount < 0 || form.discount > subtotal"
        @click="finishSale"
      >
        {{ saving ? 'Registrando...' : 'Registrar venda' }}
      </button>
    </section>
    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Resumo do estoque</h2>
          <p class="muted">Disponibilidade atual</p>
        </div>
      </div>
      <div
        v-for="product in store.activeProducts.slice(0, 6)"
        :key="product.id"
        class="stock-summary"
      >
        <span>{{ product.name }}</span><strong
          :class="{ 'warning-text': product.stock <= product.minStock }"
          >{{ quantityLabel(product.stock, product.measureUnit) }}</strong
        >
      </div>
      <p v-if="!store.activeProducts.length" class="muted">Cadastre produtos para começar.</p>
    </section>
  </div>
  <section class="panel table-panel history-panel">
    <div class="panel-heading">
      <div>
        <h2>Histórico de vendas</h2>
        <p class="muted">Vendas registradas da empresa, das mais recentes para as mais antigas.</p>
      </div>
    </div>
    <div v-if="store.salesStatus === 'loading'" class="empty-state compact">
      <strong>Carregando vendas...</strong>
    </div>
    <div v-else-if="store.salesStatus === 'error'" class="empty-state compact">
      <strong>Não foi possível carregar as vendas</strong>
      <p>{{ store.salesError }}</p>
      <button class="small-btn" @click="store.loadSales()">
        <RefreshCw :size="14" /> Tentar de novo
      </button>
    </div>
    <div v-else-if="sortedSales.length" class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Produtos</th>
            <th>Pagamento</th>
            <th>Total</th>
            <th v-if="canDelete">Ação</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="sale in sortedSales" :key="sale.id">
            <td>{{ dateLabel(sale.date) }}</td>
            <td>
              {{ sale.items.map(saleItemLabel).join(', ') }}
            </td>
            <td>{{ sale.paymentMethod }}</td>
            <td class="table-money">{{ currency(sale.total) }}</td>
            <td v-if="canDelete">
              <button
                class="icon-btn danger"
                title="Excluir venda e devolver estoque"
                @click="toDelete = sale"
              >
                <Trash2 :size="16" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty-state compact"><p>Você ainda não registrou vendas.</p></div>
  </section>
  <ConfirmDialog
    :open="toDelete !== null"
    title="Excluir venda"
    message="A venda será excluída e o estoque dos produtos será devolvido."
    confirm-label="Excluir"
    danger
    :busy="deleting"
    @confirm="confirmDelete"
    @cancel="toDelete = null"
  />
</template>
