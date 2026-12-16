<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Menu, X, CakeSlice } from 'lucide-vue-next'
import Sidebar from './components/Sidebar.vue'
import Dashboard from './components/Dashboard.vue'
import Products from './components/Products.vue'
import Labels from './components/Labels.vue'
import ProductForm from './components/ProductForm.vue'
import Expenses from './components/Expenses.vue'
import Sales from './components/Sales.vue'
import Reports from './components/Reports.vue'
import Users from './components/Users.vue'
import type { Product, Section, UserScreen } from './types'
import { ROLE_LABELS, todayISO } from './utils/format'
import { useRouter } from 'vue-router'
import { useAuthStore } from './stores/auth'
import { useConfectioneryStore } from './stores/confectionery'
import { MAX_LABEL_PRODUCTS, useLabelsStore } from './stores/labels'
import { useNotificationsStore } from './stores/notifications'
import { useReportsStore } from './stores/reports'
import { useUsersStore } from './stores/users'

const editingProduct = ref<Product | null>(null)
const mobileMenu = ref(false)
const auth = useAuthStore()
const store = useConfectioneryStore()
const usersStore = useUsersStore()
const labelsStore = useLabelsStore()
const notifications = useNotificationsStore()
const reportsStore = useReportsStore()
const router = useRouter()

/** Ordem do menu: o painel abre na primeira tela liberada. */
const MENU_ORDER: Section[] = [
  'dashboard',
  'products',
  'labels',
  'sales',
  'expenses',
  'reports',
  'users',
]
const firstSection = () => MENU_ORDER.find((section) => auth.canAccess(section)) ?? null
const current = ref<Section | null>(firstSection())

// O layout só abre com sessão válida (guarda do router): busca só os dados das telas
// liberadas, com as mesmas regras de leitura da API (senão ela responde 403).
const canRead = (...screens: UserScreen[]) => screens.some((screen) => auth.hasScreen(screen))
onMounted(() => {
  // A tela de Relatórios busca os próprios dados na API (stores/reports.ts).
  if (canRead('products', 'sales', 'dashboard')) void store.loadProducts()
  if (canRead('expenses', 'dashboard')) void store.loadExpenses()
  if (canRead('sales', 'dashboard')) void store.loadSales()
})

/**
 * Quando a sessão termina (botão Sair ou token recusado pela API), limpa os dados
 * para não mostrar a empresa anterior no próximo login e volta para a tela de login.
 */
watch(
  () => auth.isAuthenticated,
  (authenticated) => {
    if (authenticated) return
    store.resetProducts()
    store.resetExpenses()
    store.resetSales()
    usersStore.resetUsers()
    labelsStore.reset()
    reportsStore.reset()
    void router.replace({ name: 'login' })
  },
)

/**
 * O perfil mudou (ex.: rebaixado ou com telas retiradas por um admin) e a tela atual
 * deixou de ser permitida: vai para a primeira tela liberada.
 */
watch(
  () => auth.user,
  () => {
    if (current.value !== null && !auth.canAccess(current.value)) current.value = firstSection()
  },
)

function logout() {
  auth.logout()
}
const pageTitle = computed(() =>
  current.value === null
    ? 'Sem acesso'
    : {
        dashboard: 'Visão geral',
        products: 'Produtos e estoque',
        'product-form': editingProduct.value ? 'Editar produto' : 'Cadastrar produto',
        labels: 'Etiquetas',
        expenses: 'Despesas',
        sales: 'Vendas',
        reports: 'Relatórios',
        users: 'Usuários',
      }[current.value],
)
function navigate(section: Section) {
  if (!auth.canAccess(section)) return
  if (section === 'product-form') editingProduct.value = null
  current.value = section
  mobileMenu.value = false
}
function editProduct(product: Product | null) {
  editingProduct.value = product
  current.value = 'product-form'
}
/** Atalho da lista de Produtos: põe o produto na seleção de etiquetas (+1 se já estiver) e abre a tela. */
function printLabels(product: Product) {
  if (!labelsStore.add(product.id)) {
    notifications.error(`Escolha no máximo ${MAX_LABEL_PRODUCTS} produtos de cada vez.`)
    return
  }
  navigate('labels')
}
</script>

<template>
  <div class="app-layout">
    <div v-if="mobileMenu" class="mobile-overlay" @click="mobileMenu = false"></div>
    <div class="sidebar-wrap" :class="{ open: mobileMenu }">
      <Sidebar :current="current" @navigate="navigate" />
    </div>
    <main class="main-area">
      <header class="topbar">
        <button class="mobile-menu-btn" aria-label="Abrir menu" @click="mobileMenu = !mobileMenu">
          <X v-if="mobileMenu" /><Menu v-else />
        </button>
        <div class="breadcrumb">
          <span>Doce Gestão</span><span class="crumb-divider">/</span
          ><strong>{{ pageTitle }}</strong>
        </div>
        <div class="topbar-right">
          <span class="today-label">{{ todayISO().split('-').reverse().join('/') }}</span>
          <span v-if="auth.user" class="today-label"
            >{{ auth.user.name }} · {{ ROLE_LABELS[auth.user.role] }}</span
          >
          <div class="topbar-avatar"><CakeSlice :size="18" /></div>
          <button class="secondary-btn" type="button" @click="logout">Sair</button>
        </div>
      </header>
      <div class="content-area">
        <Dashboard v-if="current === 'dashboard'" />
        <Products
          v-else-if="current === 'products'"
          @edit="editProduct"
          @print-labels="printLabels"
        />
        <ProductForm
          v-else-if="current === 'product-form'"
          :product="editingProduct"
          @back="current = 'products'"
        />
        <Labels v-else-if="current === 'labels'" />
        <Expenses v-else-if="current === 'expenses'" />
        <Sales v-else-if="current === 'sales'" />
        <Reports v-else-if="current === 'reports'" />
        <Users v-else-if="current === 'users' && auth.canAccess('users')" />
        <section v-else class="panel empty-state">
          <strong>Nenhuma tela liberada</strong>
          <p>Peça a um administrador para liberar as telas que você precisa usar.</p>
        </section>
        <footer class="app-footer">
          <span>♡</span> Doce Gestão — mais organização para adoçar seus resultados.
        </footer>
      </div>
    </main>
  </div>
</template>
