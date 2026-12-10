import type { DateRange } from '@/types/date-range'
import type { Awareness, Lead, Temperature } from '@/types/pipeline'

export const ALL = 'all'
export const UNASSIGNED = 'unassigned'
export const NO_SOURCE_PAGE = 'none'

export const AWARENESS_LEVELS: Awareness[] = ['NC0', 'NC1', 'NC2', 'NC3']
export const TEMPERATURES: Temperature[] = ['quente', 'morno', 'frio']

export interface PipelineFilters {
  brokerId: string
  originId: string
  sourcePageId: string
  incomeRangeId: string
  typologyId: string
  temperatures: Temperature[]
  awareness: Awareness[]
  period: DateRange | null
}

export const DEFAULT_DATE_RANGE: DateRange = {
  from: '2026-12-01',
  to: '2026-12-31',
}

export const INITIAL_FILTERS: PipelineFilters = {
  brokerId: ALL,
  originId: ALL,
  sourcePageId: ALL,
  incomeRangeId: ALL,
  typologyId: ALL,
  temperatures: [],
  awareness: [],
  period: null,
}

export function hasActiveFilters(filters: PipelineFilters): boolean {
  return (
    filters.brokerId !== ALL ||
    filters.originId !== ALL ||
    filters.sourcePageId !== ALL ||
    filters.incomeRangeId !== ALL ||
    filters.typologyId !== ALL ||
    filters.temperatures.length > 0 ||
    filters.awareness.length > 0 ||
    filters.period !== null
  )
}

function toLocalDateKey(isoDate: string): string {
  const date = new Date(isoDate)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function matchesBroker(lead: Lead, brokerId: string): boolean {
  if (brokerId === ALL) return true
  if (brokerId === UNASSIGNED) return lead.brokerId === null
  return lead.brokerId === brokerId
}

function matchesSourcePage(lead: Lead, sourcePageId: string): boolean {
  if (sourcePageId === ALL) return true
  if (sourcePageId === NO_SOURCE_PAGE) return lead.sourcePageId === null
  return lead.sourcePageId === sourcePageId
}

function matchesPeriod(lead: Lead, period: DateRange | null): boolean {
  if (!period) return true
  const dateKey = toLocalDateKey(lead.createdAt)
  return (!period.from || dateKey >= period.from) && (!period.to || dateKey <= period.to)
}

export function filterLeads(leads: Lead[], filters: PipelineFilters): Lead[] {
  return leads.filter(
    (lead) =>
      matchesBroker(lead, filters.brokerId) &&
      (filters.originId === ALL || lead.originId === filters.originId) &&
      matchesSourcePage(lead, filters.sourcePageId) &&
      (filters.incomeRangeId === ALL || lead.incomeRangeId === filters.incomeRangeId) &&
      (filters.typologyId === ALL || lead.typologyId === filters.typologyId) &&
      (filters.temperatures.length === 0 || filters.temperatures.includes(lead.temperature)) &&
      (filters.awareness.length === 0 || filters.awareness.includes(lead.awareness)) &&
      matchesPeriod(lead, filters.period),
  )
}

export function toggleItem<T>(items: T[], item: T): T[] {
  return items.includes(item) ? items.filter((current) => current !== item) : [...items, item]
}

/** Filtros do quadro no formato de `GET /leads/board` (os mesmos de `filterLeads`, aplicados no servidor). */
export function toBoardQuery(filters: PipelineFilters): Record<string, string | undefined> {
  const value = (id: string) => (id === ALL ? undefined : id)
  return {
    brokerId: value(filters.brokerId),
    originId: value(filters.originId),
    sourcePageId: value(filters.sourcePageId),
    incomeRangeId: value(filters.incomeRangeId),
    typologyId: value(filters.typologyId),
    temperatures: filters.temperatures.length > 0 ? filters.temperatures.join(',') : undefined,
    awareness: filters.awareness.length > 0 ? filters.awareness.join(',') : undefined,
    createdFrom: filters.period?.from || undefined,
    createdTo: filters.period?.to || undefined,
  }
}
