import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ALL_SCREENS,
  currency,
  dateLabel,
  expenseCategoryLabel,
  paymentMethodLabel,
  todayISO,
} from './format'

// O Intl separa "R$" do valor com um espaço não separável (U+00A0).
const brl = (text: string) => text.replace(' ', '\u00a0')

describe('currency', () => {
  it('formata em reais com vírgula decimal e ponto de milhar', () => {
    expect(currency(1234.5)).toBe(brl('R$ 1.234,50'))
  })

  it('formata zero e valores negativos', () => {
    expect(currency(0)).toBe(brl('R$ 0,00'))
    expect(currency(-10)).toBe(brl('-R$ 10,00'))
  })
})

describe('dateLabel', () => {
  it('converte a data ISO para dd/mm/aaaa sem mudar o dia', () => {
    expect(dateLabel('2026-01-01')).toBe('01/01/2026')
    expect(dateLabel('2026-12-31')).toBe('31/12/2026')
  })
})

describe('todayISO', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('usa a data local, mesmo perto da meia-noite', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59))
    expect(todayISO()).toBe('2026-12-20')

    vi.setSystemTime(new Date(2026, 11, 21, 0, 1))
    expect(todayISO()).toBe('2026-12-21')
  })
})

describe('expenseCategoryLabel', () => {
  it('devolve o rótulo da categoria', () => {
    expect(expenseCategoryLabel('fixed_bills')).toBe('Contas fixas')
    expect(expenseCategoryLabel('other')).toBe('Outros')
  })
})

describe('paymentMethodLabel', () => {
  it('devolve o rótulo de uma forma de pagamento conhecida', () => {
    expect(paymentMethodLabel('pix')).toBe('Pix')
    expect(paymentMethodLabel('credit_card')).toBe('Cartão de crédito')
  })

  it('devolve o valor original para uma forma desconhecida', () => {
    expect(paymentMethodLabel('gateway_x')).toBe('gateway_x')
  })
})

describe('ALL_SCREENS', () => {
  it('lista as telas na ordem do menu', () => {
    expect(ALL_SCREENS).toEqual(['dashboard', 'products', 'sales', 'expenses', 'reports'])
  })
})
