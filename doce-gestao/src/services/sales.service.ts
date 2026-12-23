import type { Sale, SaleInput, SaleItem } from '../types'
import { http } from './http'

/** Formato devolvido pela API (com campos que a tela não usa). */
interface ApiSaleItem extends SaleItem {
  id: string
  saleId: string
}

interface ApiSale extends Omit<Sale, 'items'> {
  companyId: string
  createdById: string
  subtotal: number
  items: ApiSaleItem[]
  createdAt: string
  updatedAt: string
}

function toSale(api: ApiSale): Sale {
  return {
    id: api.id,
    date: api.date,
    items: api.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      measureUnit: item.measureUnit,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      unitCost: item.unitCost,
    })),
    discount: api.discount,
    paymentMethod: api.paymentMethod,
    total: api.total,
  }
}

/** Envia só os campos aceitos pela API (ela recusa campos desconhecidos). */
function toPayload(input: SaleInput): SaleInput {
  return {
    items: input.items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
    discount: input.discount,
    paymentMethod: input.paymentMethod,
    date: input.date,
  }
}

export const salesService = {
  /** Vendas da empresa, mais recentes primeiro. */
  async list(): Promise<Sale[]> {
    return (await http.get<ApiSale[]>('/sales')).map(toSale)
  },
  /** Registra a venda; a API baixa o estoque dos produtos. */
  async create(input: SaleInput): Promise<Sale> {
    return toSale(await http.post<ApiSale>('/sales', toPayload(input)))
  },
  /** Exclui a venda e devolve o estoque (só admin). */
  async remove(id: string): Promise<void> {
    await http.delete<null>(`/sales/${id}`)
  },
}
