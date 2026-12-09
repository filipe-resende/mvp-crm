import type { DateRange } from '@/types/date-range'

export const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]
export const DASHBOARD_YEARS = [2026, 2027, 2028, 2029]

/** Intervalo do mês inteiro (aaaa-mm-dd). */
export function monthRange(year: number, monthIndex: number): DateRange {
  const month = String(monthIndex + 1).padStart(2, '0')
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
  return { from: `${year}-${month}-01`, to: `${year}-${month}-${String(lastDay).padStart(2, '0')}` }
}

/** "Dezembro/2026" a partir do início do período. */
export function monthLabel(period: DateRange): string {
  const [year, month] = period.from.split('-').map(Number)
  return `${MONTH_NAMES[month - 1]}/${year}`
}
