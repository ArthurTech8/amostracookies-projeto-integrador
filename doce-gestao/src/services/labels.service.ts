import type { LabelSheet } from '../types'
import { http } from './http'

export interface LabelRequestItem {
  productId: string
  quantity: number
}

export const labelsService = {
  /** Gera as etiquetas (ZPL e layout). Não grava nada na API. */
  async build(items: LabelRequestItem[]): Promise<LabelSheet> {
    return http.post<LabelSheet>('/labels', { items })
  },
}
