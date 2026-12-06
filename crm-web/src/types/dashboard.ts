export interface DashboardDailyMetric {
  id: string
  date: string
  leadsReceived: number
  hotLeads: number
  stagePassages: Record<string, number>
  originLeads: Record<string, number>
}

export interface BrokerDailyMetric {
  id: string
  date: string
  brokerId: string
  leadsReceived: number
  stagePassages: Record<string, number>
}
