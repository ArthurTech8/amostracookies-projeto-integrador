import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { expensesService } from '../services/expenses.service'
import { errorMessage } from '../services/http'
import { productsService } from '../services/products.service'
import type { Expense, ExpenseInput, Product, ProductInput, Sale, SaleItem } from '../types'
import { makeId, todayISO } from '../utils/format'

const STORAGE_KEY = 'doce-gestao-v1'

/**
 * Vendas ainda ficam no navegador até migrarem para a API.
 * Produtos e despesas já vêm da API e não são mais salvos aqui.
 */
interface StoredData {
  sales: Sale[]
}

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

function loadData(): StoredData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredData>
      return { sales: parsed.sales ?? [] }
    }
  } catch {
    console.warn('Não foi possível carregar os dados salvos. Será usado o cadastro inicial.')
  }
  return { sales: [] }
}

export const useConfectioneryStore = defineStore('confectionery', () => {
  const loaded = loadData()
  const products = ref<Product[]>([])
  const productsStatus = ref<LoadStatus>('idle')
  const productsError = ref<string | null>(null)
  const expenses = ref<Expense[]>([])
  const expensesStatus = ref<LoadStatus>('idle')
  const expensesError = ref<string | null>(null)
  const sales = ref<Sale[]>(loaded.sales)

  watch(sales, () => {
    const data: StoredData = { sales: sales.value }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  }, { deep: true })

  const activeProducts = computed(() => products.value.filter(product => product.active))
  const fixedExpenses = computed(() => expenses.value.filter(expense => expense.recurring).reduce((sum, item) => sum + item.amount, 0))
  const lowStockProducts = computed(() => activeProducts.value.filter(product => product.stock <= product.minStock))

  function replaceProduct(updated: Product) {
    const index = products.value.findIndex(item => item.id === updated.id)
    if (index >= 0) products.value[index] = updated
    else products.value.push(updated)
  }

  async function loadProducts() {
    productsStatus.value = 'loading'
    productsError.value = null
    try {
      products.value = await productsService.list()
      productsStatus.value = 'ready'
    } catch (error) {
      productsError.value = errorMessage(error)
      productsStatus.value = 'error'
    }
  }

  /** Limpa os produtos ao sair, para não mostrar dados de outra empresa no próximo login. */
  function resetProducts() {
    products.value = []
    productsStatus.value = 'idle'
    productsError.value = null
  }

  async function saveProduct(input: ProductInput, id?: string) {
    replaceProduct(id ? await productsService.update(id, input) : await productsService.create(input))
  }

  /** "Excluir" desativa o produto na API; ele continua na lista como inativo. */
  async function deleteProduct(id: string) {
    replaceProduct(await productsService.deactivate(id))
  }

  async function addStock(id: string, quantity: number) {
    replaceProduct(await productsService.addStock(id, quantity))
  }

  async function loadExpenses() {
    expensesStatus.value = 'loading'
    expensesError.value = null
    try {
      expenses.value = await expensesService.list()
      expensesStatus.value = 'ready'
    } catch (error) {
      expensesError.value = errorMessage(error)
      expensesStatus.value = 'error'
    }
  }

  /** Limpa as despesas ao sair, para não mostrar dados de outra empresa no próximo login. */
  function resetExpenses() {
    expenses.value = []
    expensesStatus.value = 'idle'
    expensesError.value = null
  }

  async function saveExpense(input: ExpenseInput) {
    expenses.value.unshift(await expensesService.create(input))
  }

  async function deleteExpense(id: string) {
    await expensesService.remove(id)
    expenses.value = expenses.value.filter(expense => expense.id !== id)
  }

  function registerSale(items: SaleItem[], discount: number, paymentMethod: string, date = todayISO()) {
    if (!items.length) throw new Error('Adicione pelo menos um produto à venda.')
    for (const item of items) {
      const product = products.value.find(product => product.id === item.productId)
      if (!product || product.stock < item.quantity) throw new Error(`Estoque insuficiente para ${item.productName}.`)
    }
    for (const item of items) {
      const product = products.value.find(product => product.id === item.productId)
      if (product) product.stock -= item.quantity
    }
    const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
    const sale: Sale = {
      id: makeId(),
      date,
      items: items.map(item => ({ ...item })),
      discount,
      paymentMethod,
      total: Math.max(0, subtotal - discount),
    }
    sales.value.push(sale)
    return sale
  }

  function deleteSale(id: string) {
    const sale = sales.value.find(item => item.id === id)
    if (!sale) return
    for (const item of sale.items) {
      const product = products.value.find(product => product.id === item.productId)
      if (product) product.stock += item.quantity
    }
    sales.value = sales.value.filter(item => item.id !== id)
  }

  return {
    products, productsStatus, productsError, expenses, expensesStatus, expensesError, sales,
    activeProducts, fixedExpenses, lowStockProducts,
    loadProducts, resetProducts, saveProduct, deleteProduct, addStock,
    loadExpenses, resetExpenses, saveExpense, deleteExpense, registerSale, deleteSale,
  }
})