<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { Pencil, Plus, RefreshCw, UserCheck, UserX, Users } from 'lucide-vue-next'
import ConfirmDialog from './ConfirmDialog.vue'
import { useAuthStore } from '../stores/auth'
import { useNotificationsStore } from '../stores/notifications'
import { useUsersStore } from '../stores/users'
import { errorMessage } from '../services/http'
import type { CompanyRole, CompanyUser } from '../types'
import { ROLE_LABELS } from '../utils/format'

/** Mesmas regras da API (backend/src/common/validation/patterns.ts). */
const USERNAME_PATTERN = '[a-z0-9._\\-]+'
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 72

const store = useUsersStore()
const auth = useAuthStore()
const notifications = useNotificationsStore()
const roles: [CompanyRole, string][] = [
  ['staff', ROLE_LABELS.staff],
  ['admin', ROLE_LABELS.admin],
]

interface UserForm {
  name: string
  username: string
  password: string
  role: CompanyRole
}
const emptyForm = (): UserForm => ({ name: '', username: '', password: '', role: 'staff' })
const form = reactive<UserForm>(emptyForm())
const showForm = ref(false)
/** Usuário em edição; `null` quando o formulário é de cadastro. */
const editing = ref<CompanyUser | null>(null)
const saving = ref(false)
const toDeactivate = ref<CompanyUser | null>(null)
const toggling = ref(false)

/** O próprio admin não pode se rebaixar nem se desativar (regra da API). */
const editingSelf = computed(() => editing.value?.id === auth.user?.id)
const activeCount = computed(() => store.users.filter((user) => user.active).length)
const adminCount = computed(
  () => store.users.filter((user) => user.active && user.role === 'admin').length,
)

onMounted(() => {
  void store.loadUsers()
})

function openCreate() {
  editing.value = null
  Object.assign(form, emptyForm())
  showForm.value = true
}

function openEdit(user: CompanyUser) {
  editing.value = user
  Object.assign(form, { name: user.name, username: user.username, password: '', role: user.role })
  showForm.value = true
}

function closeForm() {
  showForm.value = false
  editing.value = null
  Object.assign(form, emptyForm())
}

async function submit() {
  const name = form.name.trim()
  if (!name) return
  saving.value = true
  try {
    if (editing.value) {
      await store.updateUser(editing.value.id, {
        name,
        role: editingSelf.value ? undefined : form.role,
        password: form.password ? form.password : undefined,
      })
      notifications.success(`Os dados de "${name}" foram atualizados.`)
    } else {
      await store.createUser({
        name,
        username: form.username.trim().toLowerCase(),
        password: form.password,
        role: form.role,
      })
      notifications.success(`O usuário "${name}" foi cadastrado.`)
    }
    closeForm()
  } catch (error) {
    notifications.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

async function setActive(user: CompanyUser, active: boolean) {
  toggling.value = true
  try {
    await store.updateUser(user.id, { active })
    notifications.success(
      active
        ? `O usuário "${user.name}" foi reativado.`
        : `O usuário "${user.name}" foi desativado.`,
    )
    toDeactivate.value = null
  } catch (error) {
    notifications.error(errorMessage(error))
  } finally {
    toggling.value = false
  }
}

function confirmDeactivate() {
  if (toDeactivate.value) void setActive(toDeactivate.value, false)
}
</script>

<template>
  <div class="page-heading">
    <div>
      <p class="eyebrow">PERFIS DE ACESSO</p>
      <h1>Usuários</h1>
      <p class="muted">Cadastre quem usa o sistema e defina o perfil de cada pessoa.</p>
    </div>
    <button class="primary-btn" @click="openCreate"><Plus :size="18" /> Novo usuário</button>
  </div>
  <div class="summary-grid two">
    <article class="metric-card">
      <div class="metric-top">
        <span>Usuários ativos</span><span class="metric-icon peach"><Users :size="18" /></span>
      </div>
      <strong>{{ activeCount }}</strong><small>Pessoas que conseguem entrar no sistema</small>
    </article>
    <article class="metric-card">
      <div class="metric-top">
        <span>Administradores</span><span class="metric-icon pink"><Users :size="18" /></span>
      </div>
      <strong>{{ adminCount }}</strong><small>A empresa precisa de pelo menos um ativo</small>
    </article>
  </div>
  <section class="panel">
    <div class="panel-heading">
      <div>
        <h2>O que cada perfil pode fazer</h2>
      </div>
    </div>
    <p class="muted">
      <strong>{{ ROLE_LABELS.admin }}:</strong> acessa tudo, exclui vendas e despesas e gerencia os
      usuários.
    </p>
    <p class="muted">
      <strong>{{ ROLE_LABELS.staff }}:</strong> cadastra produtos, estoque, vendas e despesas e vê
      os relatórios, mas não exclui vendas nem despesas e não gerencia usuários.
    </p>
  </section>
  <form v-if="showForm" class="panel inline-form" @submit.prevent="submit">
    <div class="panel-heading">
      <div>
        <h2>{{ editing ? 'Editar usuário' : 'Adicionar usuário' }}</h2>
        <p class="muted">
          {{
            editing
              ? 'Deixe a senha em branco para manter a atual.'
              : 'A pessoa vai entrar com o código da empresa, este usuário e a senha.'
          }}
        </p>
      </div>
    </div>
    <div class="form-grid">
      <label class="field"
        >Nome *<input
          v-model="form.name"
          required
          minlength="2"
          maxlength="120"
          placeholder="Ex.: Maria Souza" /></label
      ><label class="field"
        >Usuário *<input
          v-model="form.username"
          :disabled="editing !== null"
          :required="editing === null"
          minlength="3"
          maxlength="60"
          :pattern="USERNAME_PATTERN"
          title="Letras minúsculas, números, ponto, hífen e sublinhado."
          autocomplete="off"
          placeholder="Ex.: maria" /></label
      ><label class="field"
        >{{ editing ? 'Nova senha' : 'Senha *'
        }}<input
          v-model="form.password"
          type="password"
          :required="editing === null"
          :minlength="PASSWORD_MIN_LENGTH"
          :maxlength="PASSWORD_MAX_LENGTH"
          autocomplete="new-password" /></label
      ><label class="field"
        >Perfil<select v-model="form.role" :disabled="editingSelf">
          <option v-for="[value, label] in roles" :key="value" :value="value">
            {{ label }}
          </option>
        </select></label
      >
    </div>
    <p v-if="editingSelf" class="muted">Você não pode alterar o seu próprio perfil.</p>
    <div class="form-actions">
      <button type="button" class="secondary-btn" :disabled="saving" @click="closeForm">
        Cancelar</button
      ><button class="primary-btn" type="submit" :disabled="saving">
        {{ saving ? 'Salvando...' : 'Salvar usuário' }}
      </button>
    </div>
  </form>
  <section class="panel table-panel">
    <div class="panel-heading">
      <div>
        <h2>Usuários da empresa</h2>
        <p class="muted">Usuários desativados não conseguem entrar no sistema.</p>
      </div>
    </div>
    <div v-if="store.usersStatus === 'loading'" class="empty-state">
      <strong>Carregando usuários...</strong>
    </div>
    <div v-else-if="store.usersStatus === 'error'" class="empty-state">
      <strong>Não foi possível carregar os usuários</strong>
      <p>{{ store.usersError }}</p>
      <button class="small-btn" @click="store.loadUsers()">
        <RefreshCw :size="14" /> Tentar de novo
      </button>
    </div>
    <div v-else-if="store.users.length" class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Nome</th>
            <th>Usuário</th>
            <th>Perfil</th>
            <th>Situação</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in store.users" :key="user.id">
            <td>
              <strong>{{ user.name }}</strong><small
                v-if="user.id === auth.user?.id"
                class="table-sub"
                >Você</small
              >
            </td>
            <td>{{ user.username }}</td>
            <td>{{ ROLE_LABELS[user.role] }}</td>
            <td>
              <span class="status" :class="{ inactive: !user.active }">{{
                user.active ? 'Ativo' : 'Inativo'
              }}</span>
            </td>
            <td>
              <div class="action-buttons">
                <button class="icon-btn" title="Editar" @click="openEdit(user)">
                  <Pencil :size="16" /></button
                ><template v-if="user.id !== auth.user?.id"
                  ><button
                    v-if="user.active"
                    class="icon-btn danger"
                    title="Desativar"
                    @click="toDeactivate = user"
                  >
                    <UserX :size="16" /></button
                  ><button
                    v-else
                    class="icon-btn"
                    title="Reativar"
                    :disabled="toggling"
                    @click="setActive(user, true)"
                  >
                    <UserCheck :size="16" /></button
                ></template>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty-state"><p>Nenhum usuário cadastrado.</p></div>
  </section>
  <ConfirmDialog
    :open="toDeactivate !== null"
    title="Desativar usuário"
    :message="`“${toDeactivate?.name ?? ''}” não vai mais conseguir entrar no sistema. Você pode reativar depois.`"
    confirm-label="Desativar"
    danger
    :busy="toggling"
    @confirm="confirmDeactivate"
    @cancel="toDeactivate = null"
  />
</template>
