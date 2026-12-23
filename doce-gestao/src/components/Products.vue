<script setup lang="ts">
import { computed, ref } from 'vue'
import { PackagePlus, Pencil, Trash2, Plus, Search, RefreshCw } from 'lucide-vue-next'
import ConfirmDialog from './ConfirmDialog.vue'
import { useConfectioneryStore } from '../stores/confectionery'
import { useNotificationsStore } from '../stores/notifications'
import { errorMessage } from '../services/http'
import { isValidQuantity, priceLabel, quantityLabel, quantityStep } from '../utils/format'
import type { Product } from '../types'

const store = useConfectioneryStore()
const notifications = useNotificationsStore()
const emit = defineEmits<{ edit: [product: Product | null] }>()
const search = ref('')
const stockInput = ref<Record<string, string>>({})
const stockBusy = ref<Record<string, boolean>>({})
const toDeactivate = ref<Product | null>(null)
const deactivating = ref(false)

const filtered = computed(() =>
  store.products.filter((p) => p.name.toLowerCase().includes(search.value.toLowerCase())),
)

async function replenish(product: Product) {
  const quantity = Number(stockInput.value[product.id])
  if (!isValidQuantity(quantity, product.measureUnit) || quantity <= 0) {
    notifications.error(
      product.measureUnit === 'kg'
        ? 'Informe um peso em kg maior que zero, com até 3 casas decimais.'
        : 'Informe uma quantidade inteira maior que zero.',
    )
    return
  }
  stockBusy.value[product.id] = true
  try {
    await store.addStock(product.id, quantity)
    stockInput.value[product.id] = ''
    notifications.success(
      `Entrada de ${quantityLabel(quantity, product.measureUnit)} no estoque de ${product.name}.`,
    )
  } catch (error) {
    notifications.error(errorMessage(error))
  } finally {
    stockBusy.value[product.id] = false
  }
}

async function confirmDeactivate() {
  if (!toDeactivate.value) return
  deactivating.value = true
  try {
    await store.deleteProduct(toDeactivate.value.id)
    notifications.success(`"${toDeactivate.value.name}" foi desativado.`)
    toDeactivate.value = null
  } catch (error) {
    notifications.error(errorMessage(error))
  } finally {
    deactivating.value = false
  }
}
</script>

<template>
  <div class="page-heading">
    <div>
      <p class="eyebrow">CATÁLOGO DA CONFEITARIA</p>
      <h1>Produtos e estoque</h1>
      <p class="muted">Acompanhe seus produtos, preços e quantidades disponíveis.</p>
    </div>
    <button class="primary-btn" @click="emit('edit', null)">
      <Plus :size="18" /> Novo produto
    </button>
  </div>
  <div class="toolbar">
    <label class="search-box"
      ><Search :size="18" /><input v-model="search" placeholder="Buscar produto..." /></label
    ><span class="muted">{{ store.products.length }} produto(s) cadastrado(s)</span>
  </div>
  <section class="panel table-panel">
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
            <th>Categoria</th>
            <th>Custo</th>
            <th>Venda</th>
            <th>Margem bruta</th>
            <th>Estoque</th>
            <th>Status</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="product in filtered" :key="product.id">
            <td>
              <strong>{{ product.name }}</strong><small class="table-sub">{{
                product.description || 'Sem descrição'
              }}</small>
            </td>
            <td>{{ product.category }}</td>
            <td>{{ priceLabel(product.cost, product.measureUnit) }}</td>
            <td>{{ priceLabel(product.price, product.measureUnit) }}</td>
            <td class="positive">
              {{ priceLabel(product.price - product.cost, product.measureUnit) }}
            </td>
            <td>
              <span class="stock-pill" :class="{ low: product.stock <= product.minStock }">{{
                quantityLabel(product.stock, product.measureUnit)
              }}</span>
            </td>
            <td>
              <span class="status" :class="{ inactive: !product.active }">{{
                product.active ? 'Ativo' : 'Inativo'
              }}</span>
            </td>
            <td>
              <div class="action-buttons">
                <button class="icon-btn" title="Editar" @click="emit('edit', product)">
                  <Pencil :size="16" /></button
                ><button
                  v-if="product.active"
                  class="icon-btn danger"
                  title="Desativar"
                  @click="toDeactivate = product"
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
      <div class="empty-icon"><PackagePlus /></div>
      <strong>Nenhum produto encontrado</strong>
      <p>Cadastre um produto para começar a organizar seu estoque.</p>
    </div>
  </section>
  <section class="panel replenish-panel">
    <div class="panel-heading">
      <div>
        <h2>Entrada de estoque</h2>
        <p class="muted">Registre ingredientes prontos ou produtos produzidos para venda.</p>
      </div>
    </div>
    <div class="replenish-grid">
      <div v-for="product in store.activeProducts" :key="product.id" class="replenish-item">
        <div>
          <strong>{{ product.name }}</strong><small
            >Estoque atual: {{ quantityLabel(product.stock, product.measureUnit) }}</small
          >
        </div>
        <div class="replenish-controls">
          <input
            v-model="stockInput[product.id]"
            type="number"
            :min="quantityStep(product.measureUnit)"
            :step="quantityStep(product.measureUnit)"
            :placeholder="product.measureUnit === 'kg' ? 'kg' : 'Qtd.'"
            :disabled="stockBusy[product.id]"
            @keyup.enter="replenish(product)"
          /><button class="small-btn" :disabled="stockBusy[product.id]" @click="replenish(product)">
            {{ stockBusy[product.id] ? '...' : 'Adicionar' }}
          </button>
        </div>
      </div>
    </div>
  </section>
  <ConfirmDialog
    :open="toDeactivate !== null"
    title="Desativar produto"
    :message="`“${toDeactivate?.name ?? ''}” ficará inativo e sairá da lista de vendas. O histórico é mantido e você pode reativá-lo editando o produto.`"
    confirm-label="Desativar"
    danger
    :busy="deactivating"
    @confirm="confirmDeactivate"
    @cancel="toDeactivate = null"
  />
</template>
