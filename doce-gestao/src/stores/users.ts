import { defineStore } from 'pinia'
import { ref } from 'vue'
import { ApiError, errorMessage } from '../services/http'
import { usersService } from '../services/users.service'
import type { CompanyUser, UserCreateInput, UserUpdateInput } from '../types'
import { useAuthStore } from './auth'

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

/**
 * Usuários para a tela de Usuários: da empresa logada (admin) ou da empresa
 * escolhida pelo super admin em `companyId`.
 */
export const useUsersStore = defineStore('users', () => {
  const users = ref<CompanyUser[]>([])
  /** Empresa escolhida pelo super admin; `null` para o admin (usa a empresa do token). */
  const companyId = ref<string | null>(null)
  const usersStatus = ref<LoadStatus>('idle')
  const usersError = ref<string | null>(null)

  async function loadUsers() {
    usersStatus.value = 'loading'
    usersError.value = null
    try {
      users.value = await usersService.list(companyId.value)
      usersStatus.value = 'ready'
    } catch (error) {
      usersError.value = errorMessage(error)
      usersStatus.value = 'error'
      await refreshProfileIfForbidden(error)
    }
  }

  /** 403 aqui significa que o perfil mudou (ex.: outro admin rebaixou): atualiza a sessão. */
  async function refreshProfileIfForbidden(error: unknown) {
    if (error instanceof ApiError && error.status === 403) await useAuthStore().refreshProfile()
  }

  /** Limpa a lista ao sair, para não mostrar dados de outra empresa no próximo login. */
  function resetUsers() {
    users.value = []
    companyId.value = null
    usersStatus.value = 'idle'
    usersError.value = null
  }

  function replaceUser(updated: CompanyUser) {
    const index = users.value.findIndex((item) => item.id === updated.id)
    if (index >= 0) users.value[index] = updated
  }

  async function createUser(input: UserCreateInput) {
    try {
      const created = await usersService.create(input)
      users.value.push(created)
      users.value.sort((a, b) => a.name.localeCompare(b.name))
      return created
    } catch (error) {
      await refreshProfileIfForbidden(error)
      throw error
    }
  }

  async function updateUser(id: string, input: UserUpdateInput) {
    try {
      const updated = await usersService.update(id, input, companyId.value)
      replaceUser(updated)
      // Editou o próprio usuário: o topo da tela mostra o nome novo.
      const auth = useAuthStore()
      if (id === auth.user?.id) await auth.refreshProfile()
      return updated
    } catch (error) {
      await refreshProfileIfForbidden(error)
      throw error
    }
  }

  return {
    users,
    companyId,
    usersStatus,
    usersError,
    loadUsers,
    resetUsers,
    createUser,
    updateUser,
  }
})
