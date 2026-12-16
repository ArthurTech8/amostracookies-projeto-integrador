import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { ApiError, errorMessage } from '../services/http'
import { labelsService } from '../services/labels.service'
import type { LabelLayout, Product } from '../types'

/** Limites iguais aos da API (`POST /labels`). */
export const MAX_LABELS_PER_PRODUCT = 500
export const MAX_LABELS_PER_PRINT = 1000
export const MAX_LABEL_PRODUCTS = 100
/** Acima disso, a tela pede confirmação antes de imprimir. */
export const CONFIRM_LABELS_ABOVE = 100

interface CachedLayout {
  signature: string
  layout: LabelLayout
}

interface LayoutFailure {
  signature: string
  message: string
}

/**
 * O que aparece na etiqueta. O layout só é buscado de novo se isto mudar
 * (estoque, custo e descrição não mudam a etiqueta).
 */
const signatureOf = (product: Product) =>
  JSON.stringify([product.name, product.price, product.barcode, product.barcodeType])

/**
 * Seleção da tela de Etiquetas e cache dos layouts, só em memória (sem `localStorage`).
 *
 * Cada produto é pedido à API no máximo uma vez por sessão, enquanto o que aparece na
 * etiqueta não mudar: a quantidade não muda o layout, então mudar a quantidade, trocar de
 * aba, voltar e imprimir não fazem nova requisição. Produtos que faltam vão juntos num
 * pedido só, e um produto que já está sendo buscado não é pedido de novo.
 */
export const useLabelsStore = defineStore('labels', () => {
  /** Produto → quantidade. Só entram quantidades maiores que zero. */
  const selection = ref<Record<string, number>>({})
  const layouts = ref<Record<string, CachedLayout>>({})
  const failures = ref<Record<string, LayoutFailure>>({})
  /** Produto → assinatura que está sendo buscada agora. */
  const inFlight = new Map<string, string>()
  /** Muda a cada `reset()`: respostas de pedidos feitos antes do logout são descartadas. */
  let generation = 0

  const selectedIds = computed(() => Object.keys(selection.value))

  function quantityOf(productId: string): number {
    return selection.value[productId] ?? 0
  }

  /** Adiciona 1 etiqueta do produto. Devolve `false` se a lista já tiver o máximo de produtos. */
  function add(productId: string): boolean {
    const current = selection.value[productId]
    if (current !== undefined) {
      selection.value[productId] = Math.min(current + 1, MAX_LABELS_PER_PRODUCT)
      return true
    }
    if (selectedIds.value.length >= MAX_LABEL_PRODUCTS) return false
    selection.value[productId] = 1
    return true
  }

  /** Define a quantidade (0 tira o produto da impressão). Devolve `false` se a lista estiver cheia. */
  function setQuantity(productId: string, quantity: number): boolean {
    const value = Math.min(Math.max(Math.trunc(quantity) || 0, 0), MAX_LABELS_PER_PRODUCT)
    if (value === 0) {
      remove(productId)
      return true
    }
    if (selection.value[productId] === undefined && selectedIds.value.length >= MAX_LABEL_PRODUCTS)
      return false
    selection.value[productId] = value
    return true
  }

  function remove(productId: string) {
    const next = { ...selection.value }
    delete next[productId]
    selection.value = next
  }

  function clearSelection() {
    selection.value = {}
  }

  function layoutOf(product: Product): LabelLayout | null {
    const cached = layouts.value[product.id]
    return cached && cached.signature === signatureOf(product) ? cached.layout : null
  }

  function failureOf(product: Product): string | null {
    const failure = failures.value[product.id]
    return failure && failure.signature === signatureOf(product) ? failure.message : null
  }

  /** Esquece o erro do produto para que o próximo `ensureLayouts` tente de novo. */
  function retry(productId: string) {
    const next = { ...failures.value }
    delete next[productId]
    failures.value = next
  }

  /**
   * Busca na API só os layouts que ainda não estão no cache, não estão sendo buscados
   * e não falharam com os mesmos dados. Sem nada faltando, não faz requisição.
   */
  async function ensureLayouts(products: Product[]) {
    const missing = products.filter((product) => {
      const signature = signatureOf(product)
      return (
        layouts.value[product.id]?.signature !== signature &&
        failures.value[product.id]?.signature !== signature &&
        inFlight.get(product.id) !== signature
      )
    })
    for (let i = 0; i < missing.length; i += MAX_LABEL_PRODUCTS) {
      await fetchLayouts(missing.slice(i, i + MAX_LABEL_PRODUCTS))
    }
  }

  async function fetchLayouts(products: Product[]) {
    const signatures = new Map(products.map((product) => [product.id, signatureOf(product)]))
    const requestGeneration = generation
    signatures.forEach((signature, id) => inFlight.set(id, signature))
    try {
      const sheet = await labelsService.build(
        products.map((product) => ({ productId: product.id, quantity: 1 })),
      )
      if (requestGeneration !== generation) return
      const next = { ...layouts.value }
      for (const label of sheet.labels) {
        const signature = signatures.get(label.productId)
        if (signature !== undefined) next[label.productId] = { signature, layout: label.layout }
      }
      layouts.value = next
    } catch (error) {
      if (requestGeneration !== generation) return
      const rejectedByProduct =
        error instanceof ApiError && (error.status === 400 || error.status === 404)
      if (products.length > 1 && rejectedByProduct) {
        // A API recusa o pedido inteiro por causa de um produto (ex.: código longo demais).
        // Só neste caso os produtos do pedido são buscados um por um, em sequência,
        // para descobrir qual falhou sem travar os outros. Erro de rede ou de sessão
        // não é repetido: fica registrado até a pessoa clicar em "Tentar de novo".
        release(signatures)
        for (const product of products) await fetchLayouts([product])
        return
      }
      const next = { ...failures.value }
      signatures.forEach((signature, id) => {
        next[id] = { signature, message: errorMessage(error) }
      })
      failures.value = next
    } finally {
      if (requestGeneration === generation) release(signatures)
    }
  }

  /** Libera os produtos que ainda estão marcados com a assinatura deste pedido. */
  function release(signatures: Map<string, string>) {
    signatures.forEach((signature, id) => {
      if (inFlight.get(id) === signature) inFlight.delete(id)
    })
  }

  /** Limpa tudo ao sair, para não mostrar dados de outra empresa no próximo login. */
  function reset() {
    generation++
    selection.value = {}
    layouts.value = {}
    failures.value = {}
    inFlight.clear()
  }

  return {
    selection,
    selectedIds,
    quantityOf,
    add,
    setQuantity,
    remove,
    clearSelection,
    layoutOf,
    failureOf,
    retry,
    ensureLayouts,
    reset,
  }
})
