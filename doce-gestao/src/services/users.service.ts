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
  }
}

/** Envia só os campos aceitos pela API (ela recusa campos desconhecidos). */
function toCreatePayload(input: UserCreateInput): UserCreateInput {
  return {
    name: input.name,
    username: input.username,
    password: input.password,
    role: input.role,
  }
}

function toUpdatePayload(input: UserUpdateInput): UserUpdateInput {
  const payload: UserUpdateInput = {}
  if (input.name !== undefined) payload.name = input.name
  if (input.password !== undefined) payload.password = input.password
  if (input.role !== undefined) payload.role = input.role
  if (input.active !== undefined) payload.active = input.active
  return payload
}

/** Usuários da empresa logada. Só admin acessa (regra da API). */
export const usersService = {
  async list(): Promise<CompanyUser[]> {
    return (await http.get<ApiUser[]>('/users')).map(toUser)
  },
  async create(input: UserCreateInput): Promise<CompanyUser> {
    return toUser(await http.post<ApiUser>('/users', toCreatePayload(input)))
  },
  async update(id: string, input: UserUpdateInput): Promise<CompanyUser> {
    return toUser(await http.patch<ApiUser>(`/users/${id}`, toUpdatePayload(input)))
  },
}
