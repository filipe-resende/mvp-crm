import type { Lead, NewLead, Origin, Stage } from '../types/pipeline'
import { apiPatch, apiPost } from './api'

/** Cria o lead e atualiza os contadores mantidos manualmente na API mock (total da etapa e leads por origem). */
export async function createLead(lead: NewLead, stage: Stage, origin: Origin): Promise<Lead> {
  const created = await apiPost<Lead>('/leads', lead)
  await Promise.all([
    apiPatch<Stage>(`/stages/${stage.id}`, { total: stage.total + 1 }),
    apiPatch<Origin>(`/origins/${origin.id}`, { leadCount: origin.leadCount + 1 }),
  ])
  return created
}
