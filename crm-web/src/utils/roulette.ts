import type { Lead } from '@/types/pipeline'
import type { RouletteDay } from '@/types/settings'
import { seesAllTeams } from '@/services/session.service'
import { toSaoPauloIsoString } from './format'

/** Origens cujos leads novos entram na roleta automática; sem roleta ativa ficam no pool (Encaminhar). */
export const ROULETTE_ORIGIN_IDS: readonly string[] = ['meta-ads', 'lead-mvp', 'site-forja']

export const POOL_STAGE_ID = 'encaminhar'

/**
 * Lead da fila que a roleta de quem está logado distribui. Roleta Geral (regional, diretor, superadmin): só os leads sem
 * equipe; os de uma equipe são da roleta do gerente dela.
 */
export function isPoolLead(lead: Lead): boolean {
  return (
    lead.stageId === POOL_STAGE_ID &&
    lead.brokerId === null &&
    !lead.offeredToBrokerId &&
    (!lead.managerId || !seesAllTeams()) &&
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

/** Texto do resultado da distribuição em segundo plano. */
export function distributionMessage(distributed: number, waiting: number): string {
  const done =
    distributed === 0
      ? 'Nenhum lead oferecido.'
      : `${distributed} ${distributed === 1 ? 'lead oferecido' : 'leads oferecidos'} aos corretores da roleta.`
  if (waiting <= 0) return done
  return `${done} ${waiting} ${waiting === 1 ? 'continua' : 'continuam'} na fila: os corretores já têm uma oferta aberta ou 3 leads em Lead Recebido. Cada um recebe a próxima ao iniciar o atendimento, recusar ou deixar a oferta vencer (1 min).`
}
