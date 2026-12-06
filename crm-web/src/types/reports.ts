import type { LeadHistoryEntry } from './manager'
import type { QueueItem } from './performance'
import type { Broker, Origin, Stage } from './pipeline'

export type ReportPeriod = 'hoje' | '7d' | '30d' | 'mes' | 'tudo' | 'personalizado'

export type ManagerReportSection = 'completa' | 'etapas' | 'gargalos' | 'insights' | 'equipe'

export interface ReportsData {
  history: LeadHistoryEntry[]
  queue: QueueItem[]
  stages: Stage[]
  brokers: Broker[]
  origins: Origin[]
}

export interface ReportKpis {
  leads: number
  active: number
  sales: number
  lost: number
  visitsScheduled: number
  visitsDone: number
  noShows: number
  stalled: number
  overdueFollowUps: number
  /** Média de dias entre a captura e o fechamento; nulo sem vendas. */
  averageDaysToSale: number | null
}

export interface FunnelStageRow {
  stage: Stage
  count: number
  /** Participação sobre o total de leads do período (%). */
  share: number
  /** Conversão em relação à etapa anterior (%); nulo na primeira etapa. */
  conversion: number | null
  /** Largura da barra, proporcional à maior etapa (%). */
  barWidth: number
}

export interface BrokerReportRow {
  brokerId: string
  name: string
  leads: number
  active: number
  visits: number
  sales: number
  conversion: number
  /** Tempo médio até o primeiro contato (ms); nulo sem contatos. */
  firstContactMs: number | null
  stalled: number
  atRisk: number
}

export interface DistributionRow {
  key: string
  label: string
  count: number
  share: number
  visits: number
  sales: number
  conversion: number
}

export interface DailyVolumePoint {
  date: string
  count: number
}

export interface StalledByBroker {
  brokerId: string | null
  name: string
  count: number
}

export interface StageReportRow {
  stage: Stage
  count: number
  share: number
  /** Média de permanência na etapa (ms); nulo sem leads. */
  averageMs: number | null
  /** Volume da etapa seguinte sobre o desta etapa (%); nulo nas etapas finais. */
  advance: number | null
  stalled: number
}

export type InsightSeverity = 'alto' | 'atencao'

export interface ReportInsight {
  id: string
  title: string
  severity: InsightSeverity
  description: string
  action: string
  leads: LeadHistoryEntry[]
}
