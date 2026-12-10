import type { Lead } from '@/types/pipeline'
import { apiGet, apiPost } from './api'

/** Evento disparado quando leads mudam fora da tela (o pipeline aberto recarrega). */
export const LEADS_CHANGED_EVENT = 'mvp-crm:leads-changed'

/** Prazo da oferta da roleta: sem iniciar o atendimento nesse tempo, o lead passa para o próximo corretor. */
export const OFFER_TIMEOUT_MS = 60 * 1000
/** Intervalo da checagem de ofertas: curto, porque a oferta vence em 1 minuto. */
export const NEW_LEADS_POLL_MS = 10_000

/**
 * Ofertas abertas da roleta para o corretor logado, da mais antiga para a mais nova. O lead ainda não é dele: só
 * passa a ser quando ele inicia o atendimento.
 */
export function fetchMyLeadOffers(): Promise<Lead[]> {
  return apiGet<Lead[]>('/leads/offers')
}

/** "Iniciar atendimento": o lead passa a ser do corretor e vai para Tentativa de Contato. */
export function startLeadAttendance(lead: Lead): Promise<Lead> {
  return apiPost<Lead>(`/leads/${lead.id}/accept`, {})
}

/** "Passar para o próximo": recusa a oferta; a roleta oferece o lead ao próximo corretor livre. */
export async function declineLeadOffer(lead: Lead): Promise<void> {
  await apiPost<void>(`/leads/${lead.id}/decline`, {})
}
