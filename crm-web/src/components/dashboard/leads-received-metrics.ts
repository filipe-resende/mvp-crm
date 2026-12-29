import type { DateRange } from '@/types/date-range'
import type { LeadsReceived } from '@/types/leads-received'
import { addDays, addMonths, monthRange } from '@/utils/agenda'
import { formatPeriodLabel, formatShortDate } from '@/utils/format'

export type PeriodMode = 'day' | 'month' | 'year' | 'custom'

export interface SheetRow {
  id: string
  title: string
  detail: string
  count: number
  percent: number
}

export interface Bucket {
  /** Período do intervalo: um dia ou um mês. */
  range: DateRange
  label: string
  title: string
  count: number
}

/** Acima disso o período livre é mostrado por mês. */
const MAX_DAILY_BUCKETS = 62
const NO_SHEET = 'sem-planilha'

/** Período do modo que contém a data. */
export function rangeOf(mode: Exclude<PeriodMode, 'custom'>, date: string): DateRange {
  if (mode === 'day') return { from: date, to: date }
  if (mode === 'month') {
    const [from, to] = monthRange(date)
    return { from, to }
  }
  const year = date.slice(0, 4)
  return { from: `${year}-01-01`, to: `${year}-12-31` }
}

/** Data usada ao avançar ou voltar um dia, mês ou ano. */
export function shiftDate(mode: Exclude<PeriodMode, 'custom'>, date: string, step: 1 | -1): string {
  if (mode === 'day') return addDays(date, step)
  return addMonths(date, mode === 'month' ? step : step * 12)
}

export function periodTitle(mode: PeriodMode, range: DateRange): string {
  if (mode === 'day') return formatShortDate(range.from)
  if (mode === 'year') return range.from.slice(0, 4)
  return formatPeriodLabel(range.from, range.to)
}

function isWithin(date: string, range: DateRange): boolean {
  return date >= range.from && date <= range.to
}

export function countLeads(data: LeadsReceived, range: DateRange): number {
  return data.days.reduce((sum, day) => (isWithin(day.date, range) ? sum + day.count : sum), 0)
}

/** Uma linha por planilha (inclusive as conectadas sem leads no período), da que mais recebeu para a que menos recebeu. */
export function buildSheetRows(data: LeadsReceived, range: DateRange): SheetRow[] {
  const counts = new Map<string, number>()
  for (const day of data.days) {
    if (!isWithin(day.date, range)) continue
    const key = day.sheetId ?? NO_SHEET
    counts.set(key, (counts.get(key) ?? 0) + day.count)
  }
  const total = countLeads(data, range)
  const toRow = (id: string, title: string, detail: string): SheetRow => {
    const count = counts.get(id) ?? 0
    return { id, title, detail, count, percent: total > 0 ? (count / total) * 100 : 0 }
  }

  const rows = data.sheets
    .filter((sheet) => sheet.connected || counts.has(sheet.id))
    .map((sheet) =>
      sheet.connected
        ? toRow(sheet.id, sheet.title ?? 'Planilha sem nome', sheet.teamName ?? '')
        : toRow(sheet.id, 'Planilha desconectada', `ID ${sheet.id}`),
    )
  if (counts.has(NO_SHEET)) rows.push(toRow(NO_SHEET, 'Sem planilha', 'Cadastro manual e outras importações'))
  return rows.sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, 'pt-BR'))
}

/** Evolução no período: por mês no ano (e em períodos longos), por dia nos demais. */
export function buildBuckets(data: LeadsReceived, mode: PeriodMode, range: DateRange): Bucket[] {
  if (mode === 'day') return []
  const isMonthly = mode === 'year' || addDays(range.from, MAX_DAILY_BUCKETS) <= range.to
  const buckets: Bucket[] = []
  let cursor = range.from
  while (cursor <= range.to) {
    const full = rangeOf(isMonthly ? 'month' : 'day', cursor)
    const bucket = { from: cursor, to: full.to < range.to ? full.to : range.to }
    buckets.push({
      range: bucket,
      label: isMonthly ? `${cursor.slice(5, 7)}/${cursor.slice(2, 4)}` : cursor.slice(8, 10),
      title: isMonthly ? formatPeriodLabel(bucket.from, bucket.to) : formatShortDate(cursor),
      count: countLeads(data, bucket),
    })
    cursor = addDays(bucket.to, 1)
  }
  return buckets
}

/** Anos para escolher: do primeiro lead até o ano atual (ou o último com leads). */
export function availableYears(data: LeadsReceived, today: string): number[] {
  const years = [...data.days.map((day) => Number(day.date.slice(0, 4))), Number(today.slice(0, 4))]
  const first = years.reduce((a, b) => Math.min(a, b))
  const last = years.reduce((a, b) => Math.max(a, b))
  return Array.from({ length: last - first + 1 }, (_, index) => last - index)
}
