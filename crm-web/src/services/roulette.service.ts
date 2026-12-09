import { planDistribution, type RouletteAssignment } from '@/utils/roulette'
import type { Lead } from '@/types/pipeline'
import type { RouletteDay } from '@/types/settings'
import { toSaoPauloIsoString } from '@/utils/format'
import { apiGet, apiPatch, apiPost } from './api'

export async function fetchRouletteDay(date: string): Promise<RouletteDay | null> {
  const days = await apiGet<RouletteDay[]>('/rouletteDays', { date })
  return days[0] ?? null
}

export function saveRouletteDay(
  current: RouletteDay | null,
  date: string,
  brokerIds: string[],
  isActive: boolean = current?.isActive ?? true,
): Promise<RouletteDay> {
  const updatedAt = toSaoPauloIsoString(new Date())
  if (current) {
    const nextIndex = brokerIds.length === 0 ? 0 : current.nextIndex % brokerIds.length
    return apiPatch<RouletteDay>(`/rouletteDays/${current.id}`, {
      brokerIds,
      nextIndex,
      updatedAt,
      isActive,
    })
  }
  const body: Omit<RouletteDay, 'id'> = {
    date,
    brokerIds,
    nextIndex: 0,
    distributedCount: 0,
    updatedAt,
    isActive,
  }
  return apiPost<RouletteDay>('/rouletteDays', body)
}

export interface DistributionResult {
  day: RouletteDay
  assignments: RouletteAssignment[]
}

/** Atribui os leads do pool aos corretores da roleta salva, avançando a fila do dia. */
export async function distributePoolLeads(
  day: RouletteDay,
  poolLeads: readonly Lead[],
): Promise<DistributionResult> {
  const plan = planDistribution(poolLeads, day.brokerIds, day.nextIndex)
  for (const { lead, brokerId } of plan.assignments) {
    await apiPatch<Lead>(`/leads/${lead.id}`, { brokerId })
  }
  const updatedDay = await apiPatch<RouletteDay>(`/rouletteDays/${day.id}`, {
    nextIndex: plan.nextIndex,
    distributedCount: day.distributedCount + plan.assignments.length,
    updatedAt: toSaoPauloIsoString(new Date()),
  })
  return { day: updatedDay, assignments: plan.assignments }
}
