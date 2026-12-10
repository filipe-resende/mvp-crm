import type { BrokerDailyMetric, DashboardDailyMetric } from '@/types/dashboard'
import type { Broker, Origin, Stage } from '@/types/pipeline'
import type { TeamBrokerFilterValue } from '@/utils/team-filter'
import { apiGet } from './api'

export interface DashboardData {
  daily: DashboardDailyMetric[]
  brokerDaily: BrokerDailyMetric[]
  stages: Stage[]
  origins: Origin[]
  brokers: Broker[]
}

/**
 * Base do dashboard, igual para todos os cargos (todo mundo vê todas as equipes). `filter`: o diário consolidado já vem
 * filtrado pela API (equipe e corretor do lead); os demais dados (diário por corretor, corretores) vêm completos e cada
 * aba aplica o filtro.
 */
export async function fetchDashboardData(filter?: TeamBrokerFilterValue): Promise<DashboardData> {
  const dailyParams = {
    ...(filter?.teamId ? { managerId: filter.teamId } : {}),
    ...(filter?.brokerId ? { brokerId: filter.brokerId } : {}),
  }
  const [daily, brokerDaily, stages, origins, brokers] = await Promise.all([
    apiGet<DashboardDailyMetric[]>('/dashboardDaily', dailyParams),
    apiGet<BrokerDailyMetric[]>('/brokerDaily'),
    apiGet<Stage[]>('/stages'),
    apiGet<Origin[]>('/origins'),
    apiGet<Broker[]>('/brokers'),
  ])

  return {
    daily,
    brokerDaily,
    stages: [...stages].sort((a, b) => a.order - b.order),
    origins,
    brokers: [...brokers].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
  }
}
