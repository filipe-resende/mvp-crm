import type { Awareness, Temperature } from './pipeline'

/** Lead da base histórica com os marcos de passagem pelo funil (datas ISO em horário de Brasília). */
export interface LeadHistoryEntry {
  id: string
  name: string
  phone: string
  brokerId: string | null
  originId: string
  temperature: Temperature
  awareness: Awareness
  stageId: string
  createdAt: string
  firstContactAt: string | null
  lastContactAt: string | null
  /** Momento em que a visita foi agendada. */
  scheduledAt: string | null
  /** Data marcada para a visita. */
  visitScheduledFor: string | null
  visitedAt: string | null
  negotiationAt: string | null
  closedAt: string | null
  saleValue: number | null
  /** Região/bairro de interesse; nulo quando não informada. */
  region: string | null
  /** Lead transferido entre corretores ou distribuído pela roleta. */
  redistributed: boolean
  /** Equipe do lead (id da conta do gerente); nulo = sem equipe. */
  managerId: string | null
}
