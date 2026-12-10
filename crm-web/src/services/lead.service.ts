import type { Lead, NewLead } from '@/types/pipeline'
import { apiPost } from './api'

/** Cria o lead. A API soma o lead no total da etapa e da origem. */
export function createLead(lead: NewLead): Promise<Lead> {
  return apiPost<Lead>('/leads', lead)
}
