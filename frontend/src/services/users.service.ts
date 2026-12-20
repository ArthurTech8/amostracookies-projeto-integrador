import type { CompanyRole, CompanyUser, UserCreateInput, UserUpdateInput } from '../types'
import { http } from './http'

/** Formato devolvido pela API (com campos que a tela não usa). */
interface ApiUser extends Omit<CompanyUser, 'role'> {
  companyId: string | null
  role: CompanyRole | 'super_admin'
  createdAt: string
  updatedAt: string
}

function toUser(api: ApiUser): CompanyUser {
  return {
    id: api.id,
    name: api.name,
    username: api.username,
    // A API só devolve usuários da empresa, que nunca são super admin.
    role: api.role === 'admin' ? 'admin' : 'staff',
    active: api.active,
    allowedScreens: api.allowedScreens,
  }
}

/** Envia só os campos aceitos pela API (ela recusa campos desconhecidos). */
function toCreatePayload(input: UserCreateInput): UserCreateInput {
  return {
    name: input.name,
    username: input.username,
    password: input.password,
    role: input.role,
    ...(input.allowedScreens !== undefined ? { allowedScreens: input.allowedScreens } : {}),
  }
}

function toUpdatePayload(input: UserUpdateInput): UserUpdateInput {
  const payload: UserUpdateInput = {}
  if (input.name !== undefined) payload.name = input.name
  if (input.password !== undefined) payload.password = input.password
  if (input.role !== undefined) payload.role = input.role
  if (input.active !== undefined) payload.active = input.active
  if (input.allowedScreens !== undefined) payload.allowedScreens = input.allowedScreens
  return payload
}

/**
 * Sem `companyId`: usuários da empresa logada (só admin, regra da API).
 * Com `companyId`: usuários da empresa escolhida pelo super admin.
 */
function basePath(companyId: string | null): string {
  return companyId ? `/companies/${companyId}/users` : '/users'
}

export const usersService = {
  async list(companyId: string | null = null): Promise<CompanyUser[]> {
    return (await http.get<ApiUser[]>(basePath(companyId))).map(toUser)
  },
  /** Só admin da empresa cadastra usuários. */
  async create(input: UserCreateInput): Promise<CompanyUser> {
    return toUser(await http.post<ApiUser>('/users', toCreatePayload(input)))
  },
  async update(
    id: string,
    input: UserUpdateInput,
    companyId: string | null = null,
  ): Promise<CompanyUser> {
    return toUser(await http.patch<ApiUser>(`${basePath(companyId)}/${id}`, toUpdatePayload(input)))
  },
}
