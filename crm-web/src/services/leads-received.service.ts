import type { LeadsReceived } from '@/types/leads-received'
import { apiGet } from './api'

/** Leads recebidos por dia e planilha (gerente regional, diretor e superadmin; os demais recebem 403). */
export function fetchLeadsReceived(): Promise<LeadsReceived> {
  return apiGet<LeadsReceived>('/leadsReceived')
}
