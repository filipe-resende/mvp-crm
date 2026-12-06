import type { DateRange } from '../types/date-range'
import type { LeadHistoryEntry } from '../types/manager'
import type { QueueItem } from '../types/performance'
import type { Broker, Origin, Stage } from '../types/pipeline'
import type {
  BrokerReportRow,
  DailyVolumePoint,
  DistributionRow,
  FunnelStageRow,
  ReportInsight,
  ReportKpis,
  ReportPeriod,
  StageReportRow,
  StalledByBroker,
} from '../types/reports'
import { toCsv } from './download'

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS

export const STALLED_DAYS = 5
const RISK_DAYS = 7
const OLDEST_LEADS_LIMIT = 30

export const SALE_STAGE_ID = 'venda-concluida'
export const LOST_STAGE_ID = 'lead-perdido'
const NO_SHOW_STAGE_ID = 'nao-compareceu'
const VISIT_SCHEDULED_STAGE_ID = 'visita-agendada'
const NEGOTIATION_STAGE_IDS = new Set(['proposta-apresentada', 'negociacao-pasta', 'reserva'])

export const ALL_BROKERS = 'todos'
export const ALL_ORIGINS = 'todas'
export const META_ADS_ALL = 'meta-ads-todas'
export const FORWARDED = 'encaminhados'
const META_ADS_ORIGIN_IDS = new Set(['meta-ads', 'lead-mvp'])
export const NO_BROKER_LABEL = 'Sem corretor atribuído'
export const NO_REGION_LABEL = 'Não informada'

export const CLASSIC_PERIODS: { value: ReportPeriod; label: string }[] = [
  { value: 'hoje', label: 'Hoje' },
  { value: '7d', label: '7 Dias' },
  { value: '30d', label: '30 Dias' },
  { value: 'personalizado', label: 'Personalizado' },
]

export const MANAGER_PERIODS: { value: ReportPeriod; label: string }[] = [
  { value: 'hoje', label: 'Hoje' },
  { value: '7d', label: '7 Dias' },
  { value: '30d', label: '30 Dias' },
  { value: 'mes', label: 'Mês Atual' },
  { value: 'tudo', label: 'Tudo (Geral)' },
]

const PERIOD_DESCRIPTIONS: Record<ReportPeriod, string> = {
  hoje: 'Hoje',
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
  mes: 'Mês atual',
  tudo: 'Todo o histórico',
  personalizado: 'Período personalizado',
}

export function describePeriod(period: ReportPeriod): string {
  return PERIOD_DESCRIPTIONS[period]
}

const STAGE_ACTION_TIPS: Record<string, string> = {
  encaminhar: 'Distribuir imediatamente os leads recebidos para a equipe (roleta do dia).',
  'tentativa-contato': 'Cobrar primeiras ligações e WhatsApps da equipe com urgência (cadência).',
  'conversa-iniciada': 'Qualificar o perfil do cliente e conduzir a conversa para o agendamento.',
  retorno: 'Garantir que todos os retornos prometidos tenham data e horário na agenda.',
  'follow-up': 'Revisar a cadência de follow-up e reaquecer os leads com novas ofertas.',
  agendar: 'Propor datas concretas de visita e confirmar pelo WhatsApp.',
  'visita-agendada': 'Confirmar as visitas na véspera para reduzir o no-show.',
  'nao-compareceu': 'Reagendar as visitas perdidas em até 24 horas.',
  'visita-realizada': 'Enviar a proposta logo após a visita, enquanto o interesse está alto.',
  'proposta-apresentada': 'Tratar as objeções e envolver o gerente para destravar a proposta.',
  'negociacao-pasta': 'Acelerar a documentação e a aprovação de crédito.',
  reserva: 'Agilizar a assinatura do contrato para concluir a venda.',
  ativacoes: 'Reativar a base com campanhas e novas condições comerciais.',
}

export function getStageActionTip(stageId: string): string {
  return STAGE_ACTION_TIPS[stageId] ?? 'Revisar os leads da etapa com a equipe na reunião diária.'
}

const percentageFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

/** "1,6%", "0%", "745,5%". */
export function formatPercentage(value: number): string {
  return `${percentageFormatter.format(value)}%`
}

export function ratio(part: number, total: number): number {
  return total > 0 ? (part / total) * 100 : 0
}

/** "3d 1h", "3d", "16h 12m", "15 min" ou "—". */
export function formatElapsed(ms: number | null): string {
  if (ms === null) return '—'
  const totalMinutes = Math.max(0, Math.round(ms / 60_000))
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes} min`
}

/** "< 1 hora", "5 horas", "1 dia", "12 dias". */
export function formatStageAverage(ms: number | null): string {
  if (ms === null || ms < HOUR_MS) return '< 1 hora'
  if (ms < DAY_MS) {
    const hours = Math.round(ms / HOUR_MS)
    return `${hours} ${hours === 1 ? 'hora' : 'horas'}`
  }
  const days = Math.round(ms / DAY_MS)
  return `${days} ${days === 1 ? 'dia' : 'dias'}`
}

export function cleanBrokerName(name: string): string {
  return name.replace(/\s*\(CRECI[^)]*\)\s*$/i, '')
}

export function shiftIsoDate(isoDate: string, days: number): string {
  const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

/** Intervalo de datas (aaaa-mm-dd) do período; nulo em "Tudo". */
export function resolvePeriodRange(
  period: ReportPeriod,
  today: string,
  custom: DateRange,
): DateRange | null {
  switch (period) {
    case 'hoje':
      return { from: today, to: today }
    case '7d':
      return { from: shiftIsoDate(today, -6), to: today }
    case '30d':
      return { from: shiftIsoDate(today, -29), to: today }
    case 'mes':
      return { from: `${today.slice(0, 8)}01`, to: today }
    case 'personalizado':
      return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from }
    case 'tudo':
      return null
  }
}

/** As datas da API já estão no fuso de Brasília, então os 10 primeiros caracteres são a data local. */
function toLocalDate(isoDateTime: string): string {
  return isoDateTime.slice(0, 10)
}

export function isInRange(isoDateTime: string, range: DateRange | null): boolean {
  if (!range) return true
  const date = toLocalDate(isoDateTime)
  return date >= range.from && date <= range.to
}

export function matchesOrigin(lead: LeadHistoryEntry, originFilter: string): boolean {
  if (originFilter === ALL_ORIGINS) return true
  if (originFilter === META_ADS_ALL) return META_ADS_ORIGIN_IDS.has(lead.originId)
  if (originFilter === FORWARDED) return lead.redistributed
  return lead.originId === originFilter
}

export interface LeadFilters {
  range: DateRange | null
  brokerId: string
  originFilter: string
}

export function filterLeads(history: LeadHistoryEntry[], filters: LeadFilters): LeadHistoryEntry[] {
  return history.filter(
    (lead) =>
      isInRange(lead.createdAt, filters.range) &&
      (filters.brokerId === ALL_BROKERS || lead.brokerId === filters.brokerId) &&
      matchesOrigin(lead, filters.originFilter),
  )
}

export function isActiveLead(lead: LeadHistoryEntry): boolean {
  return lead.stageId !== SALE_STAGE_ID && lead.stageId !== LOST_STAGE_ID
}

export function idleMs(lead: LeadHistoryEntry, now: Date): number {
  return now.getTime() - Date.parse(lead.lastContactAt ?? lead.createdAt)
}

export function idleDays(lead: LeadHistoryEntry, now: Date): number {
  return Math.max(0, Math.floor(idleMs(lead, now) / DAY_MS))
}

function isIdleFor(lead: LeadHistoryEntry, now: Date, days: number): boolean {
  return isActiveLead(lead) && idleMs(lead, now) > days * DAY_MS
}

export function isStalled(lead: LeadHistoryEntry, now: Date): boolean {
  return isIdleFor(lead, now, STALLED_DAYS)
}

export function isOverdue(item: QueueItem, today: string): boolean {
  return item.completedAt === null && item.dueDate !== null && item.dueDate < today
}

export function filterOverdueQueue(queue: QueueItem[], today: string, brokerId: string): QueueItem[] {
  return queue.filter(
    (item) => isOverdue(item, today) && (brokerId === ALL_BROKERS || item.brokerId === brokerId),
  )
}

function average(values: number[]): number | null {
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null
}

export function summarizeKpis(leads: LeadHistoryEntry[], overdueFollowUps: number, now: Date): ReportKpis {
  const sales = leads.filter((lead) => lead.stageId === SALE_STAGE_ID)
  const saleDurations = sales
    .filter((lead) => lead.closedAt)
    .map((lead) => Date.parse(lead.closedAt ?? lead.createdAt) - Date.parse(lead.createdAt))
  const averageMs = average(saleDurations)

  return {
    leads: leads.length,
    active: leads.filter(isActiveLead).length,
    sales: sales.length,
    lost: leads.filter((lead) => lead.stageId === LOST_STAGE_ID).length,
    visitsScheduled: leads.filter((lead) => lead.visitScheduledFor).length,
    visitsDone: leads.filter((lead) => lead.visitedAt).length,
    noShows: leads.filter((lead) => lead.stageId === NO_SHOW_STAGE_ID).length,
    stalled: leads.filter((lead) => isStalled(lead, now)).length,
    overdueFollowUps,
    averageDaysToSale: averageMs === null ? null : Math.round(averageMs / DAY_MS),
  }
}

function countByStage(leads: LeadHistoryEntry[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const lead of leads) counts.set(lead.stageId, (counts.get(lead.stageId) ?? 0) + 1)
  return counts
}

/** Funil clássico de 14 etapas (sem "Lead Perdido"). */
export function buildFunnel(leads: LeadHistoryEntry[], stages: Stage[]): FunnelStageRow[] {
  const counts = countByStage(leads)
  const funnelStages = stages.filter((stage) => stage.id !== LOST_STAGE_ID)
  const max = Math.max(1, ...funnelStages.map((stage) => counts.get(stage.id) ?? 0))

  return funnelStages.map((stage, index) => {
    const count = counts.get(stage.id) ?? 0
    const previous = index > 0 ? (counts.get(funnelStages[index - 1]?.id ?? '') ?? 0) : null
    return {
      stage,
      count,
      share: ratio(count, leads.length),
      conversion: previous === null ? null : ratio(count, previous),
      barWidth: ratio(count, max),
    }
  })
}

export function buildBrokerRows(
  leads: LeadHistoryEntry[],
  brokers: Broker[],
  now: Date,
): BrokerReportRow[] {
  const byBroker = new Map<string, LeadHistoryEntry[]>()
  for (const lead of leads) {
    if (!lead.brokerId) continue
    const list = byBroker.get(lead.brokerId) ?? []
    list.push(lead)
    byBroker.set(lead.brokerId, list)
  }

  return brokers.map((broker) => {
    const brokerLeads = byBroker.get(broker.id) ?? []
    const sales = brokerLeads.filter((lead) => lead.stageId === SALE_STAGE_ID).length
    const firstContacts = brokerLeads
      .filter((lead) => lead.firstContactAt)
      .map((lead) => Date.parse(lead.firstContactAt ?? lead.createdAt) - Date.parse(lead.createdAt))
    return {
      brokerId: broker.id,
      name: cleanBrokerName(broker.name),
      leads: brokerLeads.length,
      active: brokerLeads.filter(isActiveLead).length,
      visits: brokerLeads.filter((lead) => lead.visitedAt).length,
      sales,
      conversion: ratio(sales, brokerLeads.length),
      firstContactMs: average(firstContacts),
      stalled: brokerLeads.filter((lead) => isStalled(lead, now)).length,
      atRisk: brokerLeads.filter((lead) => isIdleFor(lead, now, RISK_DAYS)).length,
    }
  })
}

/** Ranking clássico: vendas, visitas e volume de leads. */
export function sortByCommercialResult(rows: BrokerReportRow[]): BrokerReportRow[] {
  return [...rows].sort(
    (a, b) =>
      b.sales - a.sales ||
      b.visits - a.visits ||
      b.leads - a.leads ||
      a.name.localeCompare(b.name, 'pt-BR'),
  )
}

/** Performance gerencial: vendas e, em seguida, quem tem menos leads parados. */
export function sortByTeamHealth(rows: BrokerReportRow[]): BrokerReportRow[] {
  return [...rows].sort(
    (a, b) =>
      b.sales - a.sales ||
      a.stalled - b.stalled ||
      a.name.localeCompare(b.name, 'pt-BR'),
  )
}

function buildDistribution(
  leads: LeadHistoryEntry[],
  keyOf: (lead: LeadHistoryEntry) => string,
  labelOf: (key: string) => string,
): DistributionRow[] {
  const groups = new Map<string, LeadHistoryEntry[]>()
  for (const lead of leads) {
    const key = keyOf(lead)
    const list = groups.get(key) ?? []
    list.push(lead)
    groups.set(key, list)
  }

  return [...groups.entries()]
    .map(([key, group]) => {
      const sales = group.filter((lead) => lead.stageId === SALE_STAGE_ID).length
      return {
        key,
        label: labelOf(key),
        count: group.length,
        share: ratio(group.length, leads.length),
        visits: group.filter((lead) => lead.visitedAt).length,
        sales,
        conversion: ratio(sales, group.length),
      }
    })
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'))
}

export function buildOriginDistribution(leads: LeadHistoryEntry[], origins: Origin[]): DistributionRow[] {
  const names = new Map(origins.map((origin) => [origin.id, origin.name]))
  return buildDistribution(
    leads,
    (lead) => lead.originId,
    (key) => names.get(key) ?? key,
  )
}

export function buildRegionDistribution(leads: LeadHistoryEntry[]): DistributionRow[] {
  return buildDistribution(
    leads,
    (lead) => lead.region ?? '',
    (key) => key || NO_REGION_LABEL,
  )
}

export function buildDailyVolume(
  leads: LeadHistoryEntry[],
  range: DateRange | null,
  today: string,
): DailyVolumePoint[] {
  const firstDate = leads.reduce(
    (min, lead) => (toLocalDate(lead.createdAt) < min ? toLocalDate(lead.createdAt) : min),
    today,
  )
  const from = range?.from ?? firstDate
  const to = range?.to ?? today
  const counts = new Map<string, number>()
  for (const lead of leads) {
    const date = toLocalDate(lead.createdAt)
    counts.set(date, (counts.get(date) ?? 0) + 1)
  }

  const points: DailyVolumePoint[] = []
  for (let date = from; date <= to; date = shiftIsoDate(date, 1)) {
    points.push({ date, count: counts.get(date) ?? 0 })
  }
  return points
}

/** Cinco marcas do eixo Y, do maior para o zero. */
export function buildAxisTicks(max: number): number[] {
  const step = Math.max(1, Math.ceil(max / 4 / 5) * 5)
  return [4, 3, 2, 1, 0].map((multiplier) => multiplier * step)
}

/** Até 7 rótulos distribuídos ao longo do eixo X. */
export function pickAxisLabels<T>(points: T[], count = 7): T[] {
  if (points.length <= count) return points
  const indexes = new Set(
    Array.from({ length: count }, (_, index) => Math.round((index * (points.length - 1)) / (count - 1))),
  )
  return [...indexes].map((index) => points[index]).filter((point): point is T => point !== undefined)
}

export function formatDayMonth(isoDate: string): string {
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`
}

export function groupStalledByBroker(
  leads: LeadHistoryEntry[],
  brokers: Broker[],
  now: Date,
): StalledByBroker[] {
  const names = new Map(brokers.map((broker) => [broker.id, cleanBrokerName(broker.name)]))
  const counts = new Map<string | null, number>()
  for (const lead of leads) {
    if (!isStalled(lead, now)) continue
    counts.set(lead.brokerId, (counts.get(lead.brokerId) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([brokerId, count]) => ({
      brokerId,
      name: brokerId ? (names.get(brokerId) ?? brokerId) : NO_BROKER_LABEL,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR'))
}

export function buildStageReport(
  leads: LeadHistoryEntry[],
  stages: Stage[],
  now: Date,
): StageReportRow[] {
  const groups = new Map<string, LeadHistoryEntry[]>()
  for (const lead of leads) {
    const list = groups.get(lead.stageId) ?? []
    list.push(lead)
    groups.set(lead.stageId, list)
  }

  return stages.map((stage, index) => {
    const group = groups.get(stage.id) ?? []
    const isFinal = stage.id === SALE_STAGE_ID || stage.id === LOST_STAGE_ID
    const nextCount = groups.get(stages[index + 1]?.id ?? '')?.length ?? 0
    const durations = group.map((lead) =>
      stage.id === SALE_STAGE_ID && lead.closedAt
        ? Date.parse(lead.closedAt) - Date.parse(lead.createdAt)
        : idleMs(lead, now),
    )
    return {
      stage,
      count: group.length,
      share: ratio(group.length, leads.length),
      averageMs: average(durations),
      advance: isFinal ? null : ratio(nextCount, group.length),
      stalled: group.filter((lead) => isStalled(lead, now)).length,
    }
  })
}

/** Etapa ativa com mais leads retidos (desempate pelo maior tempo médio). */
export function findBottleneck(rows: StageReportRow[]): StageReportRow | null {
  const candidates = rows.filter(
    (row) => row.count > 0 && row.stage.id !== SALE_STAGE_ID && row.stage.id !== LOST_STAGE_ID,
  )
  return (
    candidates.sort((a, b) => b.count - a.count || (b.averageMs ?? 0) - (a.averageMs ?? 0))[0] ?? null
  )
}

export function buildInsights(
  leads: LeadHistoryEntry[],
  brokers: Broker[],
  now: Date,
): ReportInsight[] {
  const active = leads.filter(isActiveLead)
  const brokerNames = new Map(brokers.map((broker) => [broker.id, cleanBrokerName(broker.name)]))

  const idleBrokerIds = new Set<string>()
  const lastActivityByBroker = new Map<string, number>()
  for (const lead of active) {
    if (!lead.brokerId) continue
    const lastActivity = Date.parse(lead.lastContactAt ?? lead.createdAt)
    lastActivityByBroker.set(lead.brokerId, Math.max(lastActivityByBroker.get(lead.brokerId) ?? 0, lastActivity))
  }
  for (const [brokerId, lastActivity] of lastActivityByBroker) {
    if (now.getTime() - lastActivity > 4 * DAY_MS) idleBrokerIds.add(brokerId)
  }
  const idleBrokerNames = [...idleBrokerIds].map((id) => brokerNames.get(id) ?? id)

  const insights: ReportInsight[] = [
    {
      id: 'sem-interacao',
      severity: 'alto',
      leads: active.filter((lead) => isIdleFor(lead, now, RISK_DAYS)),
      title: 'leads há mais de 7 dias sem interação — Risco de Perda',
      description:
        'Contatos sem nenhuma movimentação recente no pipeline. Leads esfriam rapidamente após 7 dias de silêncio comercial.',
      action: 'Cobre os corretores responsáveis ou transfira para a etapa de Ativações / outro corretor.',
    },
    {
      id: 'visita-sem-retorno',
      severity: 'atencao',
      leads: active.filter(
        (lead) =>
          lead.stageId === VISIT_SCHEDULED_STAGE_ID &&
          now.getTime() - Date.parse(lead.scheduledAt ?? lead.lastContactAt ?? lead.createdAt) > 4 * DAY_MS,
      ),
      title: 'leads em Visita Agendada há mais de 4 dias',
      description: 'Leads marcados como visita agendada sem confirmação de realização ou atualização de resultado.',
      action:
        'Verifique se a visita já ocorreu para atualizar para "Visita Realizada" ou reagendar se não compareceu.',
    },
    {
      id: 'quentes-sem-contato',
      severity: 'alto',
      leads: active.filter((lead) => lead.temperature === 'quente' && isIdleFor(lead, now, 3)),
      title: 'leads com perfil Quente sem contato há mais de 3 dias',
      description:
        'Clientes com alto potencial de compra e alta temperatura esfriando por falta de follow-up ágil.',
      action: 'Prioridade comercial máxima: priorize contato por ligação telefônica ainda hoje.',
    },
    {
      id: 'corretores-inativos',
      severity: 'atencao',
      leads: active.filter((lead) => lead.brokerId !== null && idleBrokerIds.has(lead.brokerId)),
      title: `corretor(es) sem registrar atividade recente (${idleBrokerNames.join(', ')})`,
      description:
        'Corretores com carteira ativa de leads sem registro de interações ou ligações nos últimos 4 dias.',
      action: 'Alinhe o andamento na reunião diária ou redistribua os leads não trabalhados.',
    },
    {
      id: 'negociacoes-paradas',
      severity: 'atencao',
      leads: active.filter((lead) => NEGOTIATION_STAGE_IDS.has(lead.stageId) && isIdleFor(lead, now, 6)),
      title: 'propostas/negociações em aberto há mais de 6 dias',
      description: 'Leads no final do funil que podem ser convertidos em fechamento com auxílio gerencial.',
      action:
        'Entre em contato com os clientes para oferecer condição especial de entrada ou aprovação de crédito.',
    },
  ]

  return insights
    .filter((insight) => insight.leads.length > 0)
    .map((insight) => ({
      ...insight,
      title:
        insight.id === 'corretores-inativos'
          ? `${idleBrokerIds.size} ${insight.title}`
          : `${insight.leads.length} ${insight.title}`,
    }))
}

export function findOldestStalledLeads(leads: LeadHistoryEntry[], now: Date): LeadHistoryEntry[] {
  return leads
    .filter((lead) => isStalled(lead, now))
    .sort((a, b) => idleMs(b, now) - idleMs(a, now))
    .slice(0, OLDEST_LEADS_LIMIT)
}

export interface RiskBadge {
  label: string
  tone: 'ok' | 'warning' | 'error'
}

export function getRiskBadge(atRisk: number): RiskBadge {
  if (atRisk === 0) return { label: 'Em dia', tone: 'ok' }
  return { label: `${atRisk} em Risco`, tone: atRisk > 15 ? 'error' : 'warning' }
}

export interface ReportTableRow {
  id: string
  cells: string[]
}

export interface ReportLookups {
  stageNames: Map<string, string>
  brokerNames: Map<string, string>
  originNames: Map<string, string>
}

export function buildLookups(data: { stages: Stage[]; brokers: Broker[]; origins: Origin[] }): ReportLookups {
  return {
    stageNames: new Map(data.stages.map((stage) => [stage.id, stage.name])),
    brokerNames: new Map(data.brokers.map((broker) => [broker.id, cleanBrokerName(broker.name)])),
    originNames: new Map(data.origins.map((origin) => [origin.id, origin.name])),
  }
}

export const LEAD_LIST_COLUMNS = ['Lead', 'Telefone', 'Etapa Atual', 'Corretor Responsável', 'Dias Parado']

export function toLeadRows(leads: LeadHistoryEntry[], lookups: ReportLookups, now: Date): ReportTableRow[] {
  return [...leads]
    .sort((a, b) => idleMs(b, now) - idleMs(a, now))
    .map((lead) => ({
      id: lead.id,
      cells: [
        lead.name,
        lead.phone,
        lookups.stageNames.get(lead.stageId) ?? lead.stageId,
        lead.brokerId ? (lookups.brokerNames.get(lead.brokerId) ?? lead.brokerId) : NO_BROKER_LABEL,
        `${idleDays(lead, now)} dias`,
      ],
    }))
}

export const QUEUE_LIST_COLUMNS = ['Lead / Tarefa', 'Telefone', 'Etapa', 'Corretor', 'Vencimento']

export function toQueueRows(items: QueueItem[], lookups: ReportLookups): ReportTableRow[] {
  return [...items]
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
    .map((item) => ({
      id: item.id,
      cells: [
        item.leadName ?? 'Tarefa sem lead',
        item.phone ?? '—',
        item.stageId ? (lookups.stageNames.get(item.stageId) ?? item.stageId) : '—',
        item.brokerId ? (lookups.brokerNames.get(item.brokerId) ?? item.brokerId) : NO_BROKER_LABEL,
        item.dueDate ? `${item.dueDate.slice(8, 10)}/${item.dueDate.slice(5, 7)}/${item.dueDate.slice(0, 4)}` : '—',
      ],
    }))
}

export const LEAD_DETAIL_COLUMNS = ['Campo', 'Valor']

function formatOptionalDateTime(value: string | null): string {
  if (!value) return '—'
  return `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)} ${value.slice(11, 16)}`
}

export function toLeadDetailRows(lead: LeadHistoryEntry, lookups: ReportLookups, now: Date): ReportTableRow[] {
  const fields: [string, string][] = [
    ['Telefone', lead.phone],
    ['Etapa Atual', lookups.stageNames.get(lead.stageId) ?? lead.stageId],
    ['Corretor', lead.brokerId ? (lookups.brokerNames.get(lead.brokerId) ?? lead.brokerId) : NO_BROKER_LABEL],
    ['Origem', lookups.originNames.get(lead.originId) ?? lead.originId],
    ['Região / Bairro', lead.region ?? NO_REGION_LABEL],
    ['Temperatura', lead.temperature],
    ['Captado em', formatOptionalDateTime(lead.createdAt)],
    ['Primeiro contato', formatOptionalDateTime(lead.firstContactAt)],
    ['Último contato', formatOptionalDateTime(lead.lastContactAt)],
    ['Visita marcada para', formatOptionalDateTime(lead.visitScheduledFor)],
    ['Dias parado', `${idleDays(lead, now)} dias`],
  ]
  return fields.map(([label, value]) => ({ id: label, cells: [label, value] }))
}

export function buildClassicCsv(params: {
  periodLabel: string
  kpis: ReportKpis
  funnel: FunnelStageRow[]
  ranking: BrokerReportRow[]
  origins: DistributionRow[]
  regions: DistributionRow[]
}): string {
  const { periodLabel, kpis, funnel, ranking, origins, regions } = params
  return toCsv([
    ['Relatórios Comerciais Clássicos', periodLabel],
    [],
    ['Leads no Período', kpis.leads],
    ['Vendas Concluídas', kpis.sales],
    ['Visitas Feitas', kpis.visitsDone],
    ['Visitas Agendadas', kpis.visitsScheduled],
    ['Leads Parados (>5 dias)', kpis.stalled],
    ['Follow-ups Vencidos', kpis.overdueFollowUps],
    [],
    ...buildFunnelCsvLines(funnel),
    [],
    ...buildRankingCsvLines(ranking),
    [],
    ...buildDistributionCsvLines('Origem', origins),
    [],
    ...buildDistributionCsvLines('Região / Bairro', regions),
  ])
}

export function buildFunnelCsvLines(funnel: FunnelStageRow[]): (string | number)[][] {
  return [
    ['Etapa', 'Leads', '% do Total', 'Conversão'],
    ...funnel.map((row) => [
      row.stage.name,
      row.count,
      formatPercentage(row.share),
      row.conversion === null ? '—' : formatPercentage(row.conversion),
    ]),
  ]
}

export function buildRankingCsvLines(ranking: BrokerReportRow[]): (string | number)[][] {
  return [
    ['Posição', 'Corretor', 'Leads Recebidos', 'Em Atendimento', 'Visitas', 'Vendas', '% Conversão', 'Tempo 1º Contato'],
    ...ranking.map((row, index) => [
      `${index + 1}º`,
      row.name,
      row.leads,
      row.active,
      row.visits,
      row.sales,
      formatPercentage(row.conversion),
      formatElapsed(row.firstContactMs),
    ]),
  ]
}

export function buildDistributionCsvLines(title: string, rows: DistributionRow[]): (string | number)[][] {
  return [
    [title, 'Leads', '% do Total', 'Visitas', 'Vendas', 'Conversão'],
    ...rows.map((row) => [
      row.label,
      row.count,
      formatPercentage(row.share),
      row.visits,
      row.sales,
      formatPercentage(row.conversion),
    ]),
  ]
}

export function buildStalledCsvLines(
  stalled: StalledByBroker[],
  overdueFollowUps: number,
  redistributed: number,
): (string | number)[][] {
  return [
    ['Corretor', 'Leads Parados (>5 dias)'],
    ...stalled.map((row) => [row.name, row.count]),
    [],
    ['Follow-ups / Tarefas Vencidas', overdueFollowUps],
    ['Leads Redistribuídos', redistributed],
  ]
}

export function buildManagerCsv(params: {
  periodLabel: string
  kpis: ReportKpis
  stages: StageReportRow[]
  team: BrokerReportRow[]
  oldest: LeadHistoryEntry[]
  lookups: ReportLookups
  now: Date
}): string {
  const { periodLabel, kpis, stages, team, oldest, lookups, now } = params
  return toCsv([
    ['Relatórios Gerenciais Avançados', periodLabel],
    [],
    ['Volume no Período', kpis.leads],
    ['Ativos em Fluxo', kpis.active],
    ['Conversão Geral', formatPercentage(ratio(kpis.sales, kpis.leads))],
    ['Taxa de Perda', formatPercentage(ratio(kpis.lost, kpis.leads))],
    ['No-Show de Visitas', formatPercentage(ratio(kpis.noShows, kpis.visitsScheduled))],
    ['Tempo Médio até Venda (dias)', kpis.averageDaysToSale ?? '—'],
    [],
    ['Etapa', 'Leads', '% do Total', 'Média', 'Avanço', 'Parados >5d'],
    ...stages.map((row) => [
      row.stage.name,
      row.count,
      formatPercentage(row.share),
      formatStageAverage(row.averageMs),
      row.advance === null ? '—' : formatPercentage(row.advance),
      row.stalled,
    ]),
    [],
    ['Posição', 'Corretor', 'Leads Atribuídos', 'Ativos', 'Vendas', '% Conversão', 'Tempo 1º Contato', 'Parados (>5d)', 'Em Risco'],
    ...team.map((row, index) => [
      `${index + 1}º`,
      row.name,
      row.leads,
      row.active,
      row.sales,
      formatPercentage(row.conversion),
      formatElapsed(row.firstContactMs),
      row.stalled,
      row.atRisk,
    ]),
    [],
    LEAD_LIST_COLUMNS,
    ...toLeadRows(oldest, lookups, now).map((row) => row.cells),
  ])
}
