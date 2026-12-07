import type { DemandData, DemandMetrics, Goal, GoalTargets } from '@/types/demand'
import { apiGet, apiPut } from './api'

/** Metas da equipe e do usuário logado no mês, mais o realizado e as taxas de conversão. */
export async function fetchDemandData(month: string, userId: string | null): Promise<DemandData> {
  const [goals, metrics] = await Promise.all([
    apiGet<Goal[]>('/goals', { month }),
    apiGet<DemandMetrics>('/demandMetrics', { month }),
  ])
  return {
    teamGoal: goals.find((goal) => goal.scope === 'equipe') ?? null,
    myGoal: goals.find((goal) => goal.scope === 'individual' && goal.userId === userId) ?? null,
    metrics,
  }
}

export function saveTeamGoal(month: string, targets: GoalTargets): Promise<Goal> {
  return apiPut<Goal>(`/goals/team/${month}`, targets)
}

export function saveMyGoal(month: string, targets: GoalTargets): Promise<Goal> {
  return apiPut<Goal>(`/goals/me/${month}`, targets)
}
