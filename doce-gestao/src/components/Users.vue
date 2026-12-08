<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { Pencil, Plus, RefreshCw, UserCheck, UserX, Users } from 'lucide-vue-next'
import ConfirmDialog from './ConfirmDialog.vue'
import { useAuthStore } from '../stores/auth'
import { useNotificationsStore } from '../stores/notifications'
import { useUsersStore } from '../stores/users'
import { companiesService } from '../services/companies.service'
import { errorMessage } from '../services/http'
import type { Company, CompanyRole, CompanyUser, UserScreen } from '../types'
import { ALL_SCREENS, ROLE_LABELS, SCREEN_LABELS } from '../utils/format'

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
  allowedScreens: UserScreen[]
}
const emptyForm = (): UserForm => ({
  name: '',
  username: '',
  password: '',
  role: 'staff',
  allowedScreens: [...ALL_SCREENS],
})
const form = reactive<UserForm>(emptyForm())
const showForm = ref(false)
/** Usuário em edição; `null` quando o formulário é de cadastro. */
const editing = ref<CompanyUser | null>(null)
const saving = ref(false)
const toDeactivate = ref<CompanyUser | null>(null)
const toggling = ref(false)

/** O próprio admin não pode se rebaixar nem se desativar (regra da API). */
const editingSelf = computed(() => editing.value?.id === auth.user?.id)
/** A lista mostra só os colaboradores: admins e super admins acessam todas as telas. */
const staffUsers = computed(() => store.users.filter((user) => user.role === 'staff'))
const activeCount = computed(() => staffUsers.value.filter((user) => user.active).length)
const adminCount = computed(
  () => store.users.filter((user) => user.active && user.role === 'admin').length,
)

/** Super admin não tem empresa: escolhe de qual empresa quer ver os usuários. */
const companies = ref<Company[]>([])
const companiesError = ref<string | null>(null)

async function loadCompanies() {
  companiesError.value = null
  try {
    companies.value = await companiesService.list()
  } catch (error) {
    companiesError.value = errorMessage(error)
  }
}

function selectCompany(companyId: string) {
  closeForm()
  store.companyId = companyId || null
  if (store.companyId) void store.loadUsers()
  else store.users = []
}

onMounted(() => {
  if (auth.isSuperAdmin) void loadCompanies()
  else void store.loadUsers()
})

const screenSummary = (screens: UserScreen[]) =>
  screens.length === ALL_SCREENS.length
    ? 'Todas'
    : ALL_SCREENS.filter((screen) => screens.includes(screen))
        .map((screen) => SCREEN_LABELS[screen])
        .join(', ')

function openCreate() {
  editing.value = null
  Object.assign(form, emptyForm())
  showForm.value = true
}

function openEdit(user: CompanyUser) {
  editing.value = user
  Object.assign(form, {
    name: user.name,
    username: user.username,
    password: '',
    role: user.role,
    allowedScreens: [...user.allowedScreens],
  })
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
  const isStaff = form.role === 'staff'
  if (isStaff && form.allowedScreens.length === 0) {
    notifications.error('Libere pelo menos uma tela para o colaborador.')
    return
  }
  // A API só aceita telas para colaborador; admin acessa todas.
  const allowedScreens = isStaff
    ? ALL_SCREENS.filter((screen) => form.allowedScreens.includes(screen))
    : undefined
  saving.value = true
  try {
    if (editing.value) {
      await store.updateUser(editing.value.id, {
        name,
        role: editingSelf.value ? undefined : form.role,
        password: form.password ? form.password : undefined,
        allowedScreens,
      })
      notifications.success(`Os dados de "${name}" foram atualizados.`)
    } else {
      await store.createUser({
        name,
        username: form.username.trim().toLowerCase(),
        password: form.password,
        role: form.role,
        allowedScreens,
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
      <p class="muted">Cadastre quem usa o sistema e escolha as telas de cada colaborador.</p>
    </div>
    <button v-if="!auth.isSuperAdmin" class="primary-btn" @click="openCreate">
      <Plus :size="18" /> Novo usuário
    </button>
  </div>
  <section v-if="auth.isSuperAdmin" class="panel report-filters">
    <div class="panel-heading">
      <div>
        <h2>Empresa</h2>
        <p class="muted">Escolha a empresa para ver e editar os colaboradores dela.</p>
      </div>
    </div>
    <p v-if="companiesError" class="muted">{{ companiesError }}</p>
    <div class="filter-row">
      <label class="field grow"
        >Empresa<select
          :value="store.companyId ?? ''"
          @change="selectCompany(($event.target as HTMLSelectElement).value)"
        >
          <option value="">Selecione uma empresa</option>
          <option v-for="company in companies" :key="company.id" :value="company.id">
            {{ company.name }}{{ company.active ? '' : ' (inativa)' }}
          </option>
        </select></label
      >
    </div>
  </section>
  <div class="summary-grid two">
    <article class="metric-card">
      <div class="metric-top">
        <span>Colaboradores ativos</span><span class="metric-icon peach"><Users :size="18" /></span>
      </div>
      <strong>{{ activeCount }}</strong><small>Colaboradores que conseguem entrar no sistema</small>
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
      <strong>{{ ROLE_LABELS.staff }}:</strong> usa só as telas liberadas para ele, não exclui
      vendas nem despesas e não gerencia usuários.
    </p>
    <p class="muted">
      Esta lista mostra só os colaboradores. Administradores acessam todas as telas.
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
    <template v-if="form.role === 'staff'">
      <p class="muted">Telas que o colaborador pode acessar e usar:</p>
      <div class="filter-row">
        <label v-for="screen in ALL_SCREENS" :key="screen" class="check-field"
          ><input v-model="form.allowedScreens" type="checkbox" :value="screen" />
          {{ SCREEN_LABELS[screen] }}</label
        >
      </div>
    </template>
    <p v-else class="muted">Administradores acessam todas as telas.</p>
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
        <h2>Colaboradores da empresa</h2>
        <p class="muted">Usuários desativados não conseguem entrar no sistema.</p>
      </div>
    </div>
    <div v-if="auth.isSuperAdmin && !store.companyId" class="empty-state">
      <p>Escolha uma empresa para ver os colaboradores.</p>
    </div>
    <div v-else-if="store.usersStatus === 'loading'" class="empty-state">
      <strong>Carregando usuários...</strong>
    </div>
    <div v-else-if="store.usersStatus === 'error'" class="empty-state">
      <strong>Não foi possível carregar os usuários</strong>
      <p>{{ store.usersError }}</p>
      <button class="small-btn" @click="store.loadUsers()">
        <RefreshCw :size="14" /> Tentar de novo
      </button>
    </div>
    <div v-else-if="staffUsers.length" class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Nome</th>
            <th>Usuário</th>
            <th>Perfil</th>
            <th>Telas</th>
            <th>Situação</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in staffUsers" :key="user.id">
            <td>
              <strong>{{ user.name }}</strong><small
                v-if="user.id === auth.user?.id"
                class="table-sub"
                >Você</small
              >
            </td>
            <td>{{ user.username }}</td>
            <td>{{ ROLE_LABELS[user.role] }}</td>
            <td>{{ screenSummary(user.allowedScreens) }}</td>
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
    <div v-else class="empty-state"><p>Nenhum colaborador cadastrado.</p></div>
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
