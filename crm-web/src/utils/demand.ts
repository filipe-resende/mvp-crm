import type { DemandMetrics, DemandPlan, GoalTargets } from '@/types/demand'
import { todayIsoDate } from './agenda'

export const EMPTY_TARGETS: GoalTargets = { vgvTarget: 0, visitsTarget: 0, foldersTarget: 0 }

/** Campos numéricos do formulário ficam como texto para permitir apagar o valor enquanto digita. */
export interface TargetsDraft {
  vgvTarget: string
  visitsTarget: string
  foldersTarget: string
}

export function currentMonth(): string {
  return todayIsoDate().slice(0, 7)
}

export function toDraft(targets: GoalTargets): TargetsDraft {
  return {
    vgvTarget: String(targets.vgvTarget),
    visitsTarget: String(targets.visitsTarget),
    foldersTarget: String(targets.foldersTarget),
  }
}

export function parseAmount(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0
}

export function fromDraft(draft: TargetsDraft): GoalTargets {
  return {
    vgvTarget: parseAmount(draft.vgvTarget),
    visitsTarget: Math.round(parseAmount(draft.visitsTarget)),
    foldersTarget: Math.round(parseAmount(draft.foldersTarget)),
  }
}

/** Dias úteis (segunda a sexta) do mês aaaa-mm. */
export function workingDaysInMonth(month: string): number {
  const [year = 0, monthIndex = 1] = month.split('-').map(Number)
  const days = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate()
  let count = 0
  for (let day = 1; day <= days; day++) {
    const weekday = new Date(Date.UTC(year, monthIndex - 1, day)).getUTCDay()
    if (weekday !== 0 && weekday !== 6) count++
  }
  return count
}

export function weeksInMonth(month: string): number {
  const [year = 0, monthIndex = 1] = month.split('-').map(Number)
  return new Date(Date.UTC(year, monthIndex, 0)).getUTCDate() / 7
}

function divideUp(value: number, rate: number | null): number | null {
  return rate && rate > 0 ? Math.ceil(value / rate) : null
}

/**
 * Engenharia reversa do funil: VGV alvo → vendas (pelo ticket médio) → visitas realizadas → visitas agendadas
 * → leads, dividindo cada etapa pela taxa de conversão real do período.
 */
export function calculateDemand(
  targetVgv: number,
  ticket: number,
  metrics: DemandMetrics,
  month: string,
): DemandPlan {
  const units = targetVgv > 0 && ticket > 0 ? Math.ceil(targetVgv / ticket) : 0
  const visitsDone = units === 0 ? 0 : divideUp(units, metrics.visitedToSaleRate)
  const visitsScheduled = visitsDone === null ? null : visitsDone === 0 ? 0 : divideUp(visitsDone, metrics.scheduledToVisitedRate)
  const leads =
    visitsScheduled === null ? null : visitsScheduled === 0 ? 0 : divideUp(visitsScheduled, metrics.leadToScheduledRate)
  return {
    targetVgv,
    units,
    visitsDone,
    visitsScheduled,
    leads,
    workingDays: workingDaysInMonth(month),
    weeks: weeksInMonth(month),
  }
}

/** "65% da meta" ou "Sem meta" (meta zero). */
export function describeProgress(done: number, target: number): string {
  if (target <= 0) return 'Sem meta'
  return `${Math.round((done / target) * 100)}% da meta`
}
