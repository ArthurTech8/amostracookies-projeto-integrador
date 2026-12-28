import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { expenseItemsService, expensesService } from '../services/expenses.service'
import { errorMessage } from '../services/http'
import { productsService } from '../services/products.service'
import { salesService } from '../services/sales.service'
import type {
  Expense,
  ExpenseInput,
  ExpenseItem,
  ExpenseItemInput,
  Product,
  ProductInput,
  Sale,
  SaleInput,
} from '../types'

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Produtos, despesas e vendas da empresa logada. Tudo vem da API. */
export const useConfectioneryStore = defineStore('confectionery', () => {
  const products = ref<Product[]>([])
  const productsStatus = ref<LoadStatus>('idle')
  const productsError = ref<string | null>(null)
  const expenses = ref<Expense[]>([])
  const expensesStatus = ref<LoadStatus>('idle')
  const expensesError = ref<string | null>(null)
  /** Ingredientes e embalagens; carregados quando a tela de Despesas abre. */
  const expenseItems = ref<ExpenseItem[]>([])
  const sales = ref<Sale[]>([])
  const salesStatus = ref<LoadStatus>('idle')
  const salesError = ref<string | null>(null)

  const activeProducts = computed(() => products.value.filter((product) => product.active))
  const lowStockProducts = computed(() =>
    activeProducts.value.filter((product) => product.stock <= product.minStock),
  )

  function replaceProduct(updated: Product) {
    const index = products.value.findIndex((item) => item.id === updated.id)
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
    replaceProduct(
      id ? await productsService.update(id, input) : await productsService.create(input),
    )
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
    expenseItems.value = []
    expensesStatus.value = 'idle'
    expensesError.value = null
  }

  function replaceExpense(updated: Expense) {
    expenses.value = expenses.value.map((item) => (item.id === updated.id ? updated : item))
  }

  async function saveExpense(input: ExpenseInput, id?: string) {
    if (id) replaceExpense(await expensesService.update(id, input))
    else expenses.value.unshift(await expensesService.create(input))
  }

  async function postExpenseNow(id: string) {
    replaceExpense(await expensesService.postNow(id))
  }

  async function loadExpenseItems() {
    expenseItems.value = await expenseItemsService.list()
  }

  async function createExpenseItem(input: ExpenseItemInput) {
    const item = await expenseItemsService.create(input)
    expenseItems.value = [...expenseItems.value, item].sort((a, b) =>
      a.name.localeCompare(b.name, 'pt-BR'),
    )
    return item
  }

  async function deleteExpense(id: string) {
    await expensesService.remove(id)
    expenses.value = expenses.value.filter((expense) => expense.id !== id)
  }

  async function loadSales() {
    salesStatus.value = 'loading'
    salesError.value = null
    try {
      sales.value = await salesService.list()
      salesStatus.value = 'ready'
    } catch (error) {
      salesError.value = errorMessage(error)
      salesStatus.value = 'error'
    }
  }

  /** Limpa as vendas ao sair, para não mostrar dados de outra empresa no próximo login. */
  function resetSales() {
    sales.value = []
    salesStatus.value = 'idle'
    salesError.value = null
  }

  /** A API confere e baixa o estoque; depois os produtos são recarregados com o estoque novo. */
  async function registerSale(input: SaleInput) {
    const sale = await salesService.create(input)
    sales.value.unshift(sale)
    await loadProducts()
    return sale
  }

  /** A API devolve o estoque dos itens; depois os produtos são recarregados. */
  async function deleteSale(id: string) {
    await salesService.remove(id)
    sales.value = sales.value.filter((item) => item.id !== id)
    await loadProducts()
  }

  return {
    products,
    productsStatus,
    productsError,
    expenses,
    expensesStatus,
    expensesError,
    expenseItems,
    sales,
    salesStatus,
    salesError,
    activeProducts,
    lowStockProducts,
    loadProducts,
    resetProducts,
    saveProduct,
    deleteProduct,
    addStock,
    loadExpenses,
    resetExpenses,
    saveExpense,
    postExpenseNow,
    loadExpenseItems,
    createExpenseItem,
    deleteExpense,
    loadSales,
    resetSales,
    registerSale,
    deleteSale,
  }
})
