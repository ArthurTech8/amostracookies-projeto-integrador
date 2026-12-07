import { defineStore } from 'pinia'
import { ref } from 'vue'
import { errorMessage } from '../services/http'
import { usersService } from '../services/users.service'
import type { CompanyUser, UserCreateInput, UserUpdateInput } from '../types'

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Usuários da empresa logada, para a tela de Usuários (só admin). */
export const useUsersStore = defineStore('users', () => {
  const users = ref<CompanyUser[]>([])
  const usersStatus = ref<LoadStatus>('idle')
  const usersError = ref<string | null>(null)

  async function loadUsers() {
    usersStatus.value = 'loading'
    usersError.value = null
    try {
      users.value = await usersService.list()
      usersStatus.value = 'ready'
    } catch (error) {
      usersError.value = errorMessage(error)
      usersStatus.value = 'error'
    }
  }

  /** Limpa a lista ao sair, para não mostrar dados de outra empresa no próximo login. */
  function resetUsers() {
    users.value = []
    usersStatus.value = 'idle'
    usersError.value = null
  }

  function replaceUser(updated: CompanyUser) {
    const index = users.value.findIndex((item) => item.id === updated.id)
    if (index >= 0) users.value[index] = updated
  }

  async function createUser(input: UserCreateInput) {
    const created = await usersService.create(input)
    users.value.push(created)
    users.value.sort((a, b) => a.name.localeCompare(b.name))
    return created
  }

  async function updateUser(id: string, input: UserUpdateInput) {
    const updated = await usersService.update(id, input)
    replaceUser(updated)
    return updated
  }

  return { users, usersStatus, usersError, loadUsers, resetUsers, createUser, updateUser }
})
