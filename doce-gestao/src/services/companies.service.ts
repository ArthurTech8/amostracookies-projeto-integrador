import type { Company } from '../types'
import { http } from './http'

/** Formato devolvido pela API (com campos que a tela não usa). */
interface ApiCompany extends Company {
  createdAt: string
  updatedAt: string
}

/** Empresas da plataforma. Só super admin acessa (regra da API). */
export const companiesService = {
  async list(): Promise<Company[]> {
    return (await http.get<ApiCompany[]>('/companies')).map((api) => ({
      id: api.id,
      name: api.name,
      slug: api.slug,
      active: api.active,
    }))
  },
}
