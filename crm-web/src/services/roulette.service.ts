import { LEADS_CHANGED_EVENT } from './new-leads.service'
import type { RouletteDay } from '@/types/settings'
import { toSaoPauloIsoString } from '@/utils/format'
import { apiGet, apiPatch, apiPost } from './api'

/**
 * Roleta da data. Gerente: a da equipe dele. Quem vê todas as equipes: a Roleta Geral ou, com `managerId`, a da
 * equipe.
 */
export async function fetchRouletteDay(date: string, managerId?: string): Promise<RouletteDay | null> {
  const days = await apiGet<RouletteDay[]>('/rouletteDays', managerId ? { date, managerId } : { date })
  return days[0] ?? null
}

export function saveRouletteDay(
  current: RouletteDay | null,
  date: string,
  brokerIds: string[],
  isActive: boolean = current?.isActive ?? true,
): Promise<RouletteDay> {
  const updatedAt = toSaoPauloIsoString(new Date())
  if (current) {
    const nextIndex = brokerIds.length === 0 ? 0 : current.nextIndex % brokerIds.length
    return apiPatch<RouletteDay>(`/rouletteDays/${current.id}`, {
      brokerIds,
      nextIndex,
      updatedAt,
      isActive,
    })
  }
  const body: Omit<RouletteDay, 'id'> = {
    date,
    brokerIds,
    nextIndex: 0,
    distributedCount: 0,
    updatedAt,
    isActive,
  }
  return apiPost<RouletteDay>('/rouletteDays', body)
}

/** "distribuir": oferece os leads da fila. "redistribuir": o mesmo depois de mudar a roleta (ex.: corretor incluído). */
export type RouletteJobKind = 'distribuir' | 'redistribuir'

export interface RouletteJob {
  id: string
  kind: RouletteJobKind
  status: 'pendente' | 'processando' | 'concluido' | 'erro'
  dayId: string
  requestedAt: string
  /** Leads oferecidos a corretores livres. */
  distributed: number | null
  /** Leads que ficaram na fila (todos os corretores com 3 leads em Lead Recebido). */
  waiting: number | null
  message: string | null
}

const JOB_POLL_MS = 1500

/**
 * Pede a distribuição à API, que a faz em segundo plano (a navegação segue livre), e acompanha até concluir. Ao
 * concluir, avisa as telas abertas (o pipeline recarrega), mesmo que o diálogo da roleta já tenha sido fechado.
 */
export async function runRouletteJob(dayId: string, kind: RouletteJobKind): Promise<RouletteJob> {
  let job = await apiPost<RouletteJob>(`/rouletteDays/${dayId}/jobs?kind=${kind}`, {})
  while (job.status === 'pendente' || job.status === 'processando') {
    await new Promise((resolve) => window.setTimeout(resolve, JOB_POLL_MS))
    job = await apiGet<RouletteJob>(`/rouletteDays/jobs/${job.id}`)
  }
  if (job.status === 'concluido') window.dispatchEvent(new Event(LEADS_CHANGED_EVENT))
  return job
}
