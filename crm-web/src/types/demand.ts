export type GoalScope = 'equipe' | 'individual'

export interface GoalTargets {
  vgvTarget: number
  visitsTarget: number
  foldersTarget: number
}

export interface Goal extends GoalTargets {
  id: string
  /** aaaa-mm */
  month: string
  scope: GoalScope
  userId: string | null
  updatedAt: string
}

/** GET /api/demandMetrics: realizado do mês e taxas de conversão (0 a 1; null sem base). */
export interface DemandMetrics {
  month: string
  brokerId: string | null
  leads: number
  visitsScheduled: number
  visitsDone: number
  folders: number
  sales: number
  salesValue: number
  leadToScheduledRate: number | null
  scheduledToVisitedRate: number | null
  visitedToSaleRate: number | null
  ratesBasis: 'mes' | 'ultimos-3-meses'
  ratesLeads: number
  ratesFrom: string
  ratesTo: string
}

export interface DemandData {
  teamGoal: Goal | null
  myGoal: Goal | null
  metrics: DemandMetrics
}

/** Volume necessário calculado pela engenharia reversa do funil. null = falta taxa para calcular. */
export interface DemandPlan {
  targetVgv: number
  units: number
  visitsDone: number | null
  visitsScheduled: number | null
  leads: number | null
  workingDays: number
  weeks: number
}
