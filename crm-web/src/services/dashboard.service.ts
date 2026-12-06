import type { BrokerDailyMetric, DashboardDailyMetric } from '../types/dashboard'
import type { Broker, Origin, Stage } from '../types/pipeline'
import { apiGet } from './api'

export interface DashboardData {
  daily: DashboardDailyMetric[]
  brokerDaily: BrokerDailyMetric[]
  stages: Stage[]
  origins: Origin[]
  brokers: Broker[]
}

export async function fetchDashboardData(): Promise<DashboardData> {
  const [daily, brokerDaily, stages, origins, brokers] = await Promise.all([
    apiGet<DashboardDailyMetric[]>('/dashboardDaily'),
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
