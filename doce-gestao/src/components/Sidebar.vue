<script setup lang="ts">
import { computed } from 'vue'
import type { Section } from '../types'
import { useAuthStore } from '../stores/auth'
import {
  LayoutDashboard,
  Package,
  PlusCircle,
  Tags,
  ReceiptText,
  ShoppingCart,
  ChartNoAxesCombined,
  CakeSlice,
  Users,
} from 'lucide-vue-next'

defineProps<{ current: Section | null }>()
const emit = defineEmits<{ navigate: [section: Section] }>()
const auth = useAuthStore()
const allLinks: {
  id: Section
  label: string
  icon: typeof LayoutDashboard
}[] = [
  { id: 'dashboard', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'products', label: 'Produtos e estoque', icon: Package },
  { id: 'product-form', label: 'Cadastrar produto', icon: PlusCircle },
  { id: 'labels', label: 'Etiquetas', icon: Tags },
  { id: 'expenses', label: 'Despesas', icon: ReceiptText },
  { id: 'sales', label: 'Vendas', icon: ShoppingCart },
  { id: 'reports', label: 'Relatórios', icon: ChartNoAxesCombined },
  { id: 'users', label: 'Usuários', icon: Users },
]
/** Só aparecem as telas liberadas para o perfil e para o usuário (a API também recusa). */
const links = computed(() => allLinks.filter((link) => auth.canAccess(link.id)))
</script>

<template>
  <aside class="sidebar">
    <div class="brand">
      <div class="brand-icon"><CakeSlice :size="23" /></div>
      <div>
        <strong>doce<span>gestão</span></strong
        ><small>PAINEL DA CONFEITARIA</small>
      </div>
    </div>
    <p class="nav-caption">MENU PRINCIPAL</p>
    <nav>
      <button
        v-for="link in links"
        :key="link.id"
        class="nav-link"
        :class="{
          active: current === link.id || (current === 'product-form' && link.id === 'product-form'),
        }"
        @click="emit('navigate', link.id)"
      >
        <component :is="link.icon" :size="19" :stroke-width="1.8" />
        <span>{{ link.label }}</span>
      </button>
    </nav>
    <div class="sidebar-note">
      <div class="note-icon">♡</div>
      <strong>Feito com carinho</strong>
      <p>Organize sua confeitaria e acompanhe cada conquista.</p>
    </div>
    <div class="sidebar-footer">Doce Gestão <span>•</span> v1.0</div>
  </aside>
</template>
