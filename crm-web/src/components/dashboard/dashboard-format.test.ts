import { describe, expect, it } from 'vitest'
import {
  formatCompactCurrency,
  formatCurrency,
  formatDecimal,
  formatInteger,
  formatPercent,
  formatRate,
  formatSigned,
} from './dashboard-format'

/** Intl usa espaço não separável entre "R$" e o valor. */
const plain = (value: string) => value.replace(/\u00a0/g, ' ')

describe('formatos do dashboard (pt-BR)', () => {
  it('inteiro com ponto de milhar', () => {
    expect(formatInteger(0)).toBe('0')
    expect(formatInteger(1234567)).toBe('1.234.567')
  })

  it('percentual inteiro e taxa com uma casa', () => {
    expect(formatPercent(33.6)).toBe('34%')
    expect(formatPercent(0)).toBe('0%')
    expect(formatRate(10)).toBe('10,0%')
    expect(formatRate(33.333)).toBe('33,3%')
    expect(formatDecimal(2.25)).toBe('2,3')
  })

  it('moeda sem centavos', () => {
    expect(plain(formatCurrency(600_000))).toBe('R$ 600.000')
    expect(plain(formatCurrency(0))).toBe('R$ 0')
  })

  it('moeda abreviada em mil e milhões', () => {
    expect(formatCompactCurrency(5_900_000)).toBe('R$ 5,9 mi')
    expect(formatCompactCurrency(1_000_000)).toBe('R$ 1,0 mi')
    expect(formatCompactCurrency(600_000)).toBe('R$ 600k')
    expect(formatCompactCurrency(1_499)).toBe('R$ 1k')
    expect(plain(formatCompactCurrency(999))).toBe('R$ 999')
    expect(formatCompactCurrency(-2_000_000)).toBe('R$ -2,0 mi')
  })

  it('diferença com sinal', () => {
    expect(formatSigned(3, formatInteger)).toBe('+3')
    expect(formatSigned(-247, formatInteger)).toBe('-247')
    expect(formatSigned(0, formatInteger)).toBe('0')
    expect(formatSigned(1.5, formatDecimal)).toBe('+1,5')
  })
})
