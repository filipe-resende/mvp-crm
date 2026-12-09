import type { BrokerDailyMetric, DashboardDailyMetric } from '@/types/dashboard'
import type { LeadHistoryEntry } from '@/types/manager'
import type { Broker, Origin, Stage } from '@/types/pipeline'
import { toSaoPauloDate } from '@/components/dashboard/performance-metrics'
import { apiGet } from './api'
import { isBrokerUser } from './session.service'

export interface DashboardData {
  daily: DashboardDailyMetric[]
  brokerDaily: BrokerDailyMetric[]
  stages: Stage[]
  origins: Origin[]
  brokers: Broker[]
}

/**
 * Diário do corretor no formato do diário da empresa: passagens por etapa e leads recebidos vêm das métricas dele
 * (`brokerDaily`); leads quentes e origens, do histórico de leads dele (a API já filtra os dois pelo corretor).
 */
function buildBrokerDaily(brokerDaily: BrokerDailyMetric[], history: LeadHistoryEntry[]): DashboardDailyMetric[] {
  const byDate = new Map<string, DashboardDailyMetric>()
  const dayOf = (date: string) => {
    let day = byDate.get(date)
    if (!day) {
      day = { id: date, date, leadsReceived: 0, hotLeads: 0, stagePassages: {}, originLeads: {} }
      byDate.set(date, day)
    }
    return day
  }
  for (const metric of brokerDaily) {
    const day = dayOf(metric.date)
    day.leadsReceived += metric.leadsReceived
    for (const [stageId, count] of Object.entries(metric.stagePassages)) {
      day.stagePassages[stageId] = (day.stagePassages[stageId] ?? 0) + count
    }
  }
  for (const lead of history) {
    const day = dayOf(toSaoPauloDate(new Date(lead.createdAt)))
    day.originLeads[lead.originId] = (day.originLeads[lead.originId] ?? 0) + 1
    if (lead.temperature === 'quente') day.hotLeads += 1
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export async function fetchDashboardData(): Promise<DashboardData> {
  // Corretor: o diário da empresa não serve; o dele é montado com as métricas e o histórico dele.
  const isBroker = isBrokerUser()
  const [daily, brokerDaily, stages, origins, brokers, history] = await Promise.all([
    isBroker ? Promise.resolve<DashboardDailyMetric[]>([]) : apiGet<DashboardDailyMetric[]>('/dashboardDaily'),
    apiGet<BrokerDailyMetric[]>('/brokerDaily'),
    apiGet<Stage[]>('/stages'),
    apiGet<Origin[]>('/origins'),
    apiGet<Broker[]>('/brokers'),
    isBroker ? apiGet<LeadHistoryEntry[]>('/leadHistory') : Promise.resolve<LeadHistoryEntry[]>([]),
  ])

  return {
    daily: isBroker ? buildBrokerDaily(brokerDaily, history) : daily,
    brokerDaily,
    stages: [...stages].sort((a, b) => a.order - b.order),
    origins,
    brokers: [...brokers].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
  }
}
