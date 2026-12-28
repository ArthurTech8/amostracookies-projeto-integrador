import { afterEach, describe, expect, it, vi } from 'vitest'
import { packagePreview, packageQuantityLabel, todayInSaoPaulo, unitCostLabel } from './format'

const brl = (text: string) => text.replace(' ', '\u00a0')

describe('packagePreview', () => {
  it('4 pacotes de 5 kg a R$ 22,00 = R$ 88,00, 20 kg e R$ 4,40/kg', () => {
    const preview = packagePreview(4, 5, 'kg', 22)
    expect(preview).toEqual({ total: 88, totalQuantity: 20, quantityUnit: 'kg', unitCost: 4.4 })
    expect(packageQuantityLabel(preview.totalQuantity, preview.quantityUnit)).toBe('20 kg')
    expect(unitCostLabel(preview.unitCost, preview.quantityUnit)).toBe(brl('R$ 4,40/kg'))
  })

  it('500 g e 0,5 kg pelo mesmo preço dão o mesmo custo por kg', () => {
    expect(packagePreview(3, 500, 'g', 7.35)).toEqual(packagePreview(3, 0.5, 'kg', 7.35))
  })

  it('mostra em L e com até 4 casas quando a unidade custa menos de um centavo', () => {
    expect(packagePreview(12, 395, 'ml', 6.1)).toMatchObject({
      totalQuantity: 4.74,
      quantityUnit: 'l',
    })
    expect(unitCostLabel(packagePreview(1, 1000, 'un', 3.5).unitCost, 'un')).toBe(
      brl('R$ 0,0035/un'),
    )
  })
})

describe('todayInSaoPaulo', () => {
  afterEach(() => vi.useRealTimers())

  it('usa o dia de São Paulo, não o do aparelho', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-24T02:59:59Z'))
    expect(todayInSaoPaulo()).toBe('2026-12-23')
    vi.setSystemTime(new Date('2026-12-24T03:00:00Z'))
    expect(todayInSaoPaulo()).toBe('2026-12-24')
  })
})
