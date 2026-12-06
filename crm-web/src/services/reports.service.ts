import type { LeadHistoryEntry } from '../types/manager'
import type { QueueItem } from '../types/performance'
import type { Broker, Origin, Stage } from '../types/pipeline'
import type { ReportsData } from '../types/reports'
import { apiGet } from './api'

export async function fetchReportsData(): Promise<ReportsData> {
  const [history, queue, stages, brokers, origins] = await Promise.all([
    apiGet<LeadHistoryEntry[]>('/leadHistory'),
    apiGet<QueueItem[]>('/dailyQueue'),
    apiGet<Stage[]>('/stages'),
    apiGet<Broker[]>('/brokers'),
    apiGet<Origin[]>('/origins'),
  ])

  return {
    history,
    queue,
    stages: [...stages].sort((a, b) => a.order - b.order),
    brokers: [...brokers].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    origins,
  }
}
