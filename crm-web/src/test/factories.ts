import type { ScheduleShift } from '@/types/agenda'
import type { LeadHistoryEntry } from '@/types/manager'
import type { BrokerDailyMetric, DashboardDailyMetric } from '@/types/dashboard'
import type { QueueItem } from '@/types/performance'
import type { Broker, Origin, Stage } from '@/types/pipeline'

/** Corretores de duas equipes (9 e 15), como nos logins de teste. */
export const BROKERS: Broker[] = [
  { id: 'arthur-amaral', name: 'Arthur Amaral', shortName: 'Arthur', managerId: '9' },
  { id: 'laura-muniz', name: 'Laura Muniz', shortName: 'Laura', managerId: '9' },
  { id: 'vitor-oliveira', name: 'Vitor Oliveira', shortName: 'Vitor', managerId: '15' },
]

export function historyEntry(overrides: Partial<LeadHistoryEntry> = {}): LeadHistoryEntry {
  return {
    id: 'lead-1',
    name: 'Maria Souza',
    phone: '(31) 99999-0000',
    brokerId: 'arthur-amaral',
    originId: 'meta-ads',
    temperature: 'quente',
    awareness: 'NC1',
    stageId: 'tentativa-contato',
    createdAt: '2026-12-08T10:00:00-03:00',
    firstContactAt: null,
    lastContactAt: null,
    scheduledAt: null,
    visitScheduledFor: null,
    visitedAt: null,
    negotiationAt: null,
    closedAt: null,
    saleValue: null,
    region: null,
    redistributed: false,
    managerId: '9',
    ...overrides,
  }
}

export function shift(overrides: Partial<ScheduleShift> = {}): ScheduleShift {
  return {
    id: 'turno-1',
    brokerId: 'arthur-amaral',
    kind: 'plantao-stand',
    description: null,
    date: '2026-12-12',
    startsAt: '08:00:00',
    endsAt: '17:00:00',
    createdAt: '2026-12-10T10:00:00-03:00',
    ...overrides,
  }
}

/** As 15 etapas do funil, na ordem do catálogo. */
export const STAGES: Stage[] = [
  ['encaminhar', 'Encaminhar'],
  ['tentativa-contato', 'Tentativa de Contato'],
  ['conversa-iniciada', 'Conversa Iniciada'],
  ['retorno', 'Retorno'],
  ['follow-up', 'Follow-Up'],
  ['agendar', 'Agendar'],
  ['visita-agendada', 'Visita Agendada'],
  ['nao-compareceu', 'Não Compareceu'],
  ['visita-realizada', 'Visita Realizada'],
  ['proposta-apresentada', 'Proposta Apresentada'],
  ['negociacao-pasta', 'Negociação/Pasta'],
  ['reserva', 'Reserva'],
  ['venda-concluida', 'Venda Concluída'],
  ['ativacoes', 'Ativações'],
  ['lead-perdido', 'Lead Perdido'],
].map(([id, name], index): Stage => ({ id, name, order: index + 1, total: 0, tone: 'surface-variant', allowsBulkForward: false }))

export const ORIGINS: Origin[] = [
  { id: 'meta-ads', name: 'Meta ADS', leadCount: 0 },
  { id: 'lead-mvp', name: 'Lead MVP', leadCount: 0 },
  { id: 'indicacao', name: 'Indicação', leadCount: 0 },
  { id: 'site-forja', name: 'Site Forja', leadCount: 0 },
]

export function dailyMetric(overrides: Partial<DashboardDailyMetric> = {}): DashboardDailyMetric {
  const date = overrides.date ?? '2026-12-10'
  return { id: date, date, leadsReceived: 0, hotLeads: 0, stagePassages: {}, originLeads: {}, ...overrides }
}

export function brokerDailyMetric(overrides: Partial<BrokerDailyMetric> = {}): BrokerDailyMetric {
  const date = overrides.date ?? '2026-12-10'
  const brokerId = overrides.brokerId ?? 'arthur-amaral'
  return { id: `${date}_${brokerId}`, date, brokerId, leadsReceived: 0, stagePassages: {}, ...overrides }
}

export function queueItem(overrides: Partial<QueueItem> = {}): QueueItem {
  return {
    id: 'fila-1',
    kind: 'tarefa',
    brokerId: 'arthur-amaral',
    leadName: 'Maria Souza',
    phone: '(31) 99999-0000',
    stageId: 'retorno',
    dueDate: '2026-12-10',
    lastContactAt: null,
    completedAt: null,
    ...overrides,
  }
}
