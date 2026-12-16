import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { authService, type LoginPayload } from '../services/auth.service'
import { ApiError, onUnauthorized, tokenStorage } from '../services/http'
import type { AuthProfile, Section, UserScreen } from '../types'

type AuthStatus = 'checking' | 'authenticated' | 'anonymous'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthProfile | null>(null)
  const status = ref<AuthStatus>('checking')
  /** Mensagem exibida na tela de login (ex.: sessão expirada). */
  const sessionMessage = ref<string | null>(null)

  const isAuthenticated = computed(() => status.value === 'authenticated')
  /** Admin da empresa: gerencia usuários e exclui vendas e despesas (regras da API). */
  const isAdmin = computed(() => user.value?.role === 'admin')
  /** Super admin da plataforma: não tem empresa, só gerencia usuários das empresas. */
  const isSuperAdmin = computed(() => user.value?.role === 'super_admin')

  /** Tela de negócio liberada: admin acessa todas; colaborador, as da lista. */
  function hasScreen(screen: UserScreen): boolean {
    if (!user.value || isSuperAdmin.value) return false
    return isAdmin.value || user.value.allowedScreens.includes(screen)
  }

  /** Se a seção do menu pode ser aberta. A API aplica as mesmas regras. */
  function canAccess(section: Section): boolean {
    if (section === 'users') return isAdmin.value || isSuperAdmin.value
    // Cadastro e etiquetas fazem parte da tela de Produtos (a API usa a mesma regra).
    return hasScreen(section === 'product-form' || section === 'labels' ? 'products' : section)
  }

  function clearSession(message: string | null = null) {
    tokenStorage.clear()
    user.value = null
    status.value = 'anonymous'
    sessionMessage.value = message
  }

  onUnauthorized(() => clearSession('Sua sessão expirou. Entre novamente.'))

  /** Restaura a sessão salva, se o token ainda for válido. */
  async function init() {
    if (status.value === 'authenticated') return

    const token = tokenStorage.get()
    if (!token) {
      status.value = 'anonymous'
      return
    }
    status.value = 'checking'
    try {
      user.value = await authService.me()
      status.value = 'authenticated'
      sessionMessage.value = null
    } catch (error) {
      clearSession(
        error instanceof ApiError && error.status === 0
          ? error.message
          : 'Sua sessão expirou. Entre novamente.',
      )
    }
  }

  /**
   * Atualiza nome e perfil de quem está logado (ex.: após editar o próprio usuário
   * ou após a API responder 403 porque outro admin mudou o perfil).
   */
  async function refreshProfile() {
    if (status.value !== 'authenticated') return
    try {
      user.value = await authService.me()
    } catch {
      // 401 já encerra a sessão pelo onUnauthorized; outros erros mantêm o perfil atual.
    }
  }

  async function login(payload: LoginPayload) {
    const response = await authService.login(payload)
    tokenStorage.set(response.accessToken)
    user.value = response.user
    sessionMessage.value = null
    status.value = 'authenticated'
  }

  function logout() {
    clearSession()
  }

  return {
    user,
    status,
    sessionMessage,
    isAuthenticated,
    isAdmin,
    isSuperAdmin,
    hasScreen,
    canAccess,
    init,
    refreshProfile,
    login,
    logout,
  }
})
