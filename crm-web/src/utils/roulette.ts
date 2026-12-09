import type { Lead } from '@/types/pipeline'
import type { RouletteDay } from '@/types/settings'
import { toSaoPauloIsoString } from './format'

/** Origens cujos leads novos entram na roleta automática; sem roleta ativa ficam no pool (Encaminhar). */
export const ROULETTE_ORIGIN_IDS: readonly string[] = ['meta-ads', 'lead-mvp', 'site-forja']

export const POOL_STAGE_ID = 'encaminhar'

export function isPoolLead(lead: Lead): boolean {
  return (
    lead.stageId === POOL_STAGE_ID &&
    lead.brokerId === null &&
    ROULETTE_ORIGIN_IDS.includes(lead.originId)
  )
}

/** Roleta em funcionamento: ligada ("Roleta Ativa") e com ao menos um corretor. */
export function isRouletteRunning(day: RouletteDay | null): boolean {
  return day !== null && day.isActive && day.brokerIds.length > 0
}

export function getTodayDate(): string {
  return toSaoPauloIsoString(new Date()).slice(0, 10)
}

const NAME_PARTICLES = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

function capitalize(word: string): string {
  const lower = word.toLocaleLowerCase('pt-BR')
  return NAME_PARTICLES.has(lower) ? lower : `${lower.charAt(0).toLocaleUpperCase('pt-BR')}${lower.slice(1)}`
}

/** Nome curto exibido na roleta: primeiro nome + sobrenome seguinte (mantendo partículas como "de"). */
export function getRouletteLabel(fullName: string): string {
  const words = fullName.split(/\s+/).filter(Boolean)
  const label: string[] = []
  for (const word of words) {
    label.push(capitalize(word))
    const isParticle = NAME_PARTICLES.has(word.toLocaleLowerCase('pt-BR'))
    if (label.length >= 2 && !isParticle) break
  }
  return label.join(' ')
}

export function moveItem<T>(items: readonly T[], index: number, offset: -1 | 1): T[] {
  const target = index + offset
  if (target < 0 || target >= items.length) return [...items]
  const next = [...items]
  const [item] = next.splice(index, 1)
  if (item !== undefined) next.splice(target, 0, item)
  return next
}

export interface RouletteAssignment {
  lead: Lead
  brokerId: string
}

/** Distribui os leads em rodízio contínuo a partir da posição atual da fila. */
export function planDistribution(
  leads: readonly Lead[],
  brokerIds: readonly string[],
  nextIndex: number,
): { assignments: RouletteAssignment[]; nextIndex: number } {
  if (brokerIds.length === 0) return { assignments: [], nextIndex: 0 }
  let cursor = nextIndex % brokerIds.length
  const ordered = [...leads].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const assignments = ordered.map((lead) => {
    const brokerId = brokerIds[cursor] ?? ''
    cursor = (cursor + 1) % brokerIds.length
    return { lead, brokerId }
  })
  return { assignments, nextIndex: cursor }
}
