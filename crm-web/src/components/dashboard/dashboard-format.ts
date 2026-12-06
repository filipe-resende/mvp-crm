const integerFormatter = new Intl.NumberFormat('pt-BR')
const percentFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const rateFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

export function formatInteger(value: number): string {
  return integerFormatter.format(value)
}

export function formatPercent(value: number): string {
  return `${percentFormatter.format(value)}%`
}

export function formatRate(value: number): string {
  return `${rateFormatter.format(value)}%`
}

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
})

export function formatCurrency(value: number): string {
  return currencyFormatter.format(value)
}

export function formatDecimal(value: number): string {
  return rateFormatter.format(value)
}

/** Valores monetários abreviados: "R$ 5,9 mi", "R$ 600k". */
export function formatCompactCurrency(value: number): string {
  const absolute = Math.abs(value)
  if (absolute >= 1_000_000) return `R$ ${rateFormatter.format(value / 1_000_000)} mi`
  if (absolute >= 1_000) return `R$ ${integerFormatter.format(Math.round(value / 1_000))}k`
  return formatCurrency(value)
}

/** Diferença com sinal explícito: "+3", "-247", "+1,5". */
export function formatSigned(value: number, formatter: (value: number) => string): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : ''
  return `${sign}${formatter(Math.abs(value))}`
}
