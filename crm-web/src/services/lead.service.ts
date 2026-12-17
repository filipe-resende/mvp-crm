import type { Lead, NewLead } from '@/types/pipeline'
import { apiGet, apiPost } from './api'

/** Cria o lead. A API soma o lead no total da etapa e da origem. */
export function createLead(lead: NewLead): Promise<Lead> {
  return apiPost<Lead>('/leads', lead)
}

export type LeadPassageKind = 'oferta' | 'atendimento'
export type LeadPassageOutcome = 'aguardando' | 'aceitou' | 'nao-aceitou' | 'atual' | 'voltou-fila' | 'passou-adiante'

/**
 * Passagem do lead por um corretor: oferta da roleta ou atendimento, com as etapas a que ele chegou. Os campos de
 * autor (`startedBy`, `endedBy`, `by`) trazem o nome de quem fez a alteração; `null` = o sistema (roleta, prazo).
 */
export interface LeadBrokerPassage {
  brokerId: string
  brokerName: string
  kind: LeadPassageKind
  startedAt: string
  endedAt: string | null
  outcome: LeadPassageOutcome
  steps: { stageId: string; at: string; by: string | null }[]
  startedBy: string | null
  endedBy: string | null
}

/** Histórico de passagem pelos corretores, do mais antigo para o mais novo (só gerência). */
export function fetchLeadBrokerHistory(leadId: string): Promise<LeadBrokerPassage[]> {
  return apiGet<LeadBrokerPassage[]>(`/leads/${encodeURIComponent(leadId)}/broker-history`)
}
