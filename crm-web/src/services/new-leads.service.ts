import type { Lead, Stage } from '@/types/pipeline'
import { apiGet } from './api'
import { moveLead } from './pipeline.service'

/** Etapa onde caem os leads entregues ao corretor (no "Meu Pipeline": "Lead Recebido"). */
const RECEIVED_STAGE_ID = 'encaminhar'
/** Primeira ação do corretor: tirar o lead de "Lead Recebido" conta como ação (zera a regra das 12 h). */
const FIRST_CONTACT_STAGE_ID = 'tentativa-contato'
/** Depois de 12 h sem ação o lead volta para a fila; alertas mais antigos que isso não fazem sentido. */
const ALERT_WINDOW_MS = 12 * 60 * 60 * 1000
/** Intervalo da checagem: o mesmo da leitura da planilha e da roleta no backend (60 s). */
export const NEW_LEADS_POLL_MS = 60_000

function seenKey(brokerId: string): string {
  return `mvp-crm:seen-leads:${brokerId}`
}

/** Leads já avisados a este corretor (por navegador), para o alerta não voltar a cada checagem. */
function readSeen(brokerId: string): Set<string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(seenKey(brokerId)) ?? '[]')
    return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

export function markLeadSeen(brokerId: string, leadId: string): void {
  const seen = readSeen(brokerId)
  seen.add(leadId)
  // Guarda só os últimos 200: os antigos já saíram de "Lead Recebido" ou voltaram para a fila.
  localStorage.setItem(seenKey(brokerId), JSON.stringify([...seen].slice(-200)))
}

/**
 * Leads novos do corretor (roleta do dia ou encaminhamento) ainda em "Lead Recebido", recebidos nas últimas 12 h e
 * ainda não avisados. A API já devolve só os leads do corretor logado.
 */
export async function fetchUnseenReceivedLeads(brokerId: string): Promise<Lead[]> {
  const leads = await apiGet<Lead[]>('/leads', { stageId: RECEIVED_STAGE_ID })
  const seen = readSeen(brokerId)
  const now = Date.now()
  return leads
    .filter(
      (lead) =>
        lead.brokerId === brokerId &&
        !seen.has(lead.id) &&
        lead.assignedAt != null &&
        now - new Date(lead.assignedAt).getTime() < ALERT_WINDOW_MS,
    )
    .sort((a, b) => (a.assignedAt ?? '').localeCompare(b.assignedAt ?? ''))
}

/** "Iniciar atendimento": move o lead para Tentativa de Contato (a ação que segura o lead com o corretor). */
export async function startLeadAttendance(lead: Lead): Promise<void> {
  const stages = await apiGet<Stage[]>('/stages')
  const from = stages.find((stage) => stage.id === lead.stageId)
  const to = stages.find((stage) => stage.id === FIRST_CONTACT_STAGE_ID)
  if (!from || !to) throw new Error('Etapas do pipeline não encontradas.')
  await moveLead(lead, from, to)
}
