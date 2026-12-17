import type { Broker, Origin, Stage, Temperature, Awareness } from '@/types/pipeline'
import type { DateRange } from '@/types/date-range'
import type { LeadHistoryEntry } from '@/types/manager'
import type { BrokerDailyMetric, DashboardDailyMetric } from '@/types/dashboard'
import { toCsv } from '@/utils/download'

/** Ticket médio fixo usado para estimar o VGV (valor geral de vendas). */
export const FIXED_TICKET = 600_000
/** Conversão visita → venda abaixo deste patamar (%) exige atenção da gerência. */
export const HEALTHY_CONVERSION = 20
/** Conversão visita → venda a partir deste patamar (%) é considerada alta performance. */
export const HIGH_CONVERSION = 60
export const STALLED_DAYS = 5
export const COOLING_HOURS = 24

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
const INACTIVE_STAGES = new Set(['venda-concluida', 'reserva', 'lead-perdido'])

export interface PeriodTotals {
  leads: number
  conversation: number
  scheduled: number
  visits: number
  negotiation: number
  reservation: number
  sales: number
}

type DailySource = Pick<DashboardDailyMetric | BrokerDailyMetric, 'date' | 'leadsReceived' | 'stagePassages'>

function emptyTotals(): PeriodTotals {
  return { leads: 0, conversation: 0, scheduled: 0, visits: 0, negotiation: 0, reservation: 0, sales: 0 }
}

function isInPeriod(isoDate: string | null, period: DateRange): boolean {
  if (!isoDate) return false
  const date = isoDate.slice(0, 10)
  return date >= period.from && date <= period.to
}

function sumTotals(days: DailySource[], period: DateRange): PeriodTotals {
  const totals = emptyTotals()
  for (const day of days) {
    if (!isInPeriod(day.date, period)) continue
    const passages = day.stagePassages
    const passage = (stageId: string) => passages[stageId] ?? 0
    totals.leads += day.leadsReceived
    totals.conversation += passage('conversa-iniciada')
    totals.scheduled += passage('visita-agendada')
    totals.visits += passage('visita-realizada')
    totals.negotiation += passage('proposta-apresentada') + passage('negociacao-pasta')
    totals.reservation += passage('reserva')
    totals.sales += passage('venda-concluida')
  }
  return totals
}

function shiftIsoDateOneMonthBack(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const target = new Date(Date.UTC(year, month - 2, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(day, lastDay))
  return target.toISOString().slice(0, 10)
}

export function previousMonthPeriod(period: DateRange): DateRange {
  return { from: shiftIsoDateOneMonthBack(period.from), to: shiftIsoDateOneMonthBack(period.to) }
}

function groupBy<T, K>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
}

function percentage(part: number, total: number): number {
  return total > 0 ? (part / total) * 100 : 0
}

export interface BusinessOverview {
  current: PeriodTotals
  previous: PeriodTotals
  soldVgv: number
  previousSoldVgv: number
  reservedVgv: number
  negotiationVgv: number
  leadDelta: number
  conversionRate: number
  conversionDelta: number
}

export function summarizeBusiness(daily: DashboardDailyMetric[], period: DateRange): BusinessOverview {
  const current = sumTotals(daily, period)
  const previous = sumTotals(daily, previousMonthPeriod(period))
  const conversionRate = percentage(current.sales, current.leads)
  return {
    current,
    previous,
    soldVgv: current.sales * FIXED_TICKET,
    previousSoldVgv: previous.sales * FIXED_TICKET,
    reservedVgv: current.reservation * FIXED_TICKET,
    negotiationVgv: current.negotiation * FIXED_TICKET,
    leadDelta: current.leads - previous.leads,
    conversionRate,
    conversionDelta: conversionRate - percentage(previous.sales, previous.leads),
  }
}

export type BrokerDiagnosis = 'alta' | 'ajuda' | 'estavel'

export interface BrokerRankingRow {
  broker: Broker
  totals: PeriodTotals
  /** Conversão visita → venda (%); `null` quando não houve visitas. */
  visitConversion: number | null
  /** Ticket médio das vendas registradas na base histórica do corretor. */
  averageTicket: number | null
  /** Tempo médio (dias) entre a entrada do lead e o primeiro contato. */
  averageResponseDays: number | null
  diagnosis: BrokerDiagnosis
}

function average(values: number[]): number | null {
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null
}

function elapsedDays(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS
}

function diagnose(totals: PeriodTotals, conversion: number | null): BrokerDiagnosis {
  if (conversion === null) return 'estavel'
  if (conversion < HEALTHY_CONVERSION) return 'ajuda'
  if (totals.sales > 0 && conversion >= HIGH_CONVERSION) return 'alta'
  return 'estavel'
}

function hasActivity(totals: PeriodTotals): boolean {
  return Object.values(totals).some((value) => value > 0)
}

export function buildBrokerRanking(
  brokerDaily: BrokerDailyMetric[],
  brokers: Broker[],
  history: LeadHistoryEntry[],
  period: DateRange,
): BrokerRankingRow[] {
  const dailyByBroker = groupBy(brokerDaily, (day) => day.brokerId)
  const historyByBroker = groupBy(history, (lead) => lead.brokerId)

  const rows = brokers.flatMap((broker): BrokerRankingRow[] => {
    const totals = sumTotals(dailyByBroker.get(broker.id) ?? [], period)
    if (!hasActivity(totals)) return []
    const leads = historyByBroker.get(broker.id) ?? []
    const visitConversion = totals.visits > 0 ? percentage(totals.sales, totals.visits) : null
    return [
      {
        broker,
        totals,
        visitConversion,
        averageTicket: average(leads.flatMap((lead) => (lead.saleValue === null ? [] : [lead.saleValue]))),
        averageResponseDays: average(
          leads.flatMap((lead) =>
            lead.firstContactAt ? [elapsedDays(lead.createdAt, lead.firstContactAt)] : [],
          ),
        ),
        diagnosis: diagnose(totals, visitConversion),
      },
    ]
  })

  return rows.sort(
    (a, b) =>
      b.totals.sales - a.totals.sales ||
      (b.visitConversion ?? -1) - (a.visitConversion ?? -1) ||
      b.totals.visits - a.totals.visits ||
      b.totals.leads - a.totals.leads ||
      a.broker.name.localeCompare(b.broker.name, 'pt-BR'),
  )
}

/** Quantas equipes aparecem na classificação (pódio + 4º e 5º). */
export const TEAM_RANKING_SIZE = 5
/** Visitas mínimas para a equipe disputar o troféu de melhor conversão (evita 1 visita, 1 venda = 100%). */
export const MIN_VISITS_FOR_CONVERSION_AWARD = 3

export interface TeamRankingRow {
  team: { id: string; name: string }
  totals: PeriodTotals
  /** Corretores da equipe com movimentação no período. */
  activeBrokers: number
  /** Conversão lead → venda (%); `null` quando não houve leads. */
  leadConversion: number | null
  /** Conversão visita → venda (%); `null` quando não houve visitas. */
  visitConversion: number | null
}

/**
 * Ranking de todas as equipes com movimento (a tela mostra as {@link TEAM_RANKING_SIZE} primeiras): soma o diário dos corretores de cada equipe (equipe = conta do
 * gerente, `broker.managerId`). Corretores sem equipe ficam de fora. Ordem: vendas, visitas, conversão visita → venda,
 * conversão lead → venda, leads e nome.
 */
export function buildTeamRanking(
  brokerDaily: BrokerDailyMetric[],
  brokers: Broker[],
  teams: { id: string; name: string }[],
  period: DateRange,
): TeamRankingRow[] {
  const dailyByBroker = groupBy(brokerDaily, (day) => day.brokerId)
  const brokersByTeam = groupBy(
    brokers.filter((broker) => broker.managerId),
    (broker) => broker.managerId as string,
  )

  const rows = teams.flatMap((team): TeamRankingRow[] => {
    const totals = emptyTotals()
    let activeBrokers = 0
    for (const broker of brokersByTeam.get(team.id) ?? []) {
      const brokerTotals = sumTotals(dailyByBroker.get(broker.id) ?? [], period)
      if (!hasActivity(brokerTotals)) continue
      activeBrokers += 1
      for (const key of Object.keys(totals) as (keyof PeriodTotals)[]) totals[key] += brokerTotals[key]
    }
    if (!hasActivity(totals)) return []
    return [
      {
        team,
        totals,
        activeBrokers,
        leadConversion: totals.leads > 0 ? percentage(totals.sales, totals.leads) : null,
        visitConversion: totals.visits > 0 ? percentage(totals.sales, totals.visits) : null,
      },
    ]
  })

  return rows.sort(
    (a, b) =>
      b.totals.sales - a.totals.sales ||
      b.totals.visits - a.totals.visits ||
      (b.visitConversion ?? -1) - (a.visitConversion ?? -1) ||
      (b.leadConversion ?? -1) - (a.leadConversion ?? -1) ||
      b.totals.leads - a.totals.leads ||
      a.team.name.localeCompare(b.team.name, 'pt-BR'),
  )
}

export type TeamAwardId = 'vendas' | 'visitas' | 'conversao'

export interface TeamAward {
  id: TeamAwardId
  /** Equipe vencedora; `null` quando ninguém pontuou na categoria. */
  winner: TeamRankingRow | null
  /** Valor da vencedora na categoria (vendas, visitas ou % visita → venda). */
  value: number
}

/**
 * Troféus do período entre todas as equipes do ranking (já ordenado: no empate, ganha a mais bem classificada).
 * Conversão visita → venda só vale com {@link MIN_VISITS_FOR_CONVERSION_AWARD} visitas ou mais.
 */
export function pickTeamAwards(ranking: TeamRankingRow[]): TeamAward[] {
  function best(id: TeamAwardId, valueOf: (row: TeamRankingRow) => number | null): TeamAward {
    let winner: TeamRankingRow | null = null
    let value = 0
    for (const row of ranking) {
      const current = valueOf(row)
      if (current !== null && current > value) {
        winner = row
        value = current
      }
    }
    return { id, winner, value }
  }
  return [
    best('vendas', (row) => row.totals.sales),
    best('visitas', (row) => row.totals.visits),
    best('conversao', (row) =>
      row.totals.visits >= MIN_VISITS_FOR_CONVERSION_AWARD ? row.visitConversion : null,
    ),
  ]
}

export type ComparisonStageId =
  | 'recebido'
  | 'conversa'
  | 'agendada'
  | 'realizada'
  | 'negociacao'
  | 'fechamento'

export interface ComparisonStageDefinition {
  id: ComparisonStageId
  label: string
  value: (totals: PeriodTotals) => number
}

/** As 6 etapas oficiais usadas no funil comparativo. */
export const COMPARISON_STAGES: ComparisonStageDefinition[] = [
  { id: 'recebido', label: 'Lead Recebido', value: (t) => t.leads },
  { id: 'conversa', label: 'Conversa Iniciada', value: (t) => t.conversation },
  { id: 'agendada', label: 'Visita Agendada', value: (t) => t.scheduled },
  { id: 'realizada', label: 'Visita Realizada', value: (t) => t.visits },
  { id: 'negociacao', label: 'Negociação/Pasta', value: (t) => t.negotiation },
  { id: 'fechamento', label: 'Reserva + Venda Concluída', value: (t) => t.reservation + t.sales },
]

export interface ComparisonStage {
  definition: ComparisonStageDefinition
  team: number
  brokerA: number
  brokerB: number
}

export function buildFunnelComparison(
  daily: DashboardDailyMetric[],
  brokerDaily: BrokerDailyMetric[],
  brokerAId: string,
  brokerBId: string,
  period: DateRange,
): ComparisonStage[] {
  const team = sumTotals(daily, period)
  const brokerA = sumTotals(brokerDaily.filter((day) => day.brokerId === brokerAId), period)
  const brokerB = sumTotals(brokerDaily.filter((day) => day.brokerId === brokerBId), period)
  return COMPARISON_STAGES.map((definition) => ({
    definition,
    team: definition.value(team),
    brokerA: definition.value(brokerA),
    brokerB: definition.value(brokerB),
  }))
}

export interface DistributionRow<TKey extends string> {
  key: TKey
  count: number
  percent: number
}

export interface OriginConversionRow {
  origin: Origin
  leads: number
  visits: number
  sales: number
  conversion: number
}

export interface LeadQuality {
  total: number
  temperatures: DistributionRow<Temperature>[]
  awareness: DistributionRow<Awareness>[]
  origins: OriginConversionRow[]
}

const TEMPERATURES: Temperature[] = ['quente', 'morno', 'frio']
const AWARENESS_LEVELS: Awareness[] = ['NC0', 'NC1', 'NC2', 'NC3']

function distribution<TKey extends string>(
  keys: TKey[],
  leads: LeadHistoryEntry[],
  keyOf: (lead: LeadHistoryEntry) => TKey,
): DistributionRow<TKey>[] {
  return keys.map((key) => {
    const count = leads.filter((lead) => keyOf(lead) === key).length
    return { key, count, percent: percentage(count, leads.length) }
  })
}

/** Qualidade dos leads que entraram na base durante o período. */
export function summarizeLeadQuality(
  history: LeadHistoryEntry[],
  origins: Origin[],
  period: DateRange,
): LeadQuality {
  const leads = history.filter((lead) => isInPeriod(lead.createdAt, period))
  const leadsByOrigin = groupBy(leads, (lead) => lead.originId)

  const originRows = origins
    .map((origin): OriginConversionRow => {
      const originLeads = leadsByOrigin.get(origin.id) ?? []
      const sales = originLeads.filter((lead) => lead.closedAt !== null).length
      return {
        origin,
        leads: originLeads.length,
        visits: originLeads.filter((lead) => lead.visitedAt !== null).length,
        sales,
        conversion: percentage(sales, originLeads.length),
      }
    })
    .filter((row) => row.leads > 0)
    .sort((a, b) => b.conversion - a.conversion || b.leads - a.leads)

  return {
    total: leads.length,
    temperatures: distribution(TEMPERATURES, leads, (lead) => lead.temperature),
    awareness: distribution(AWARENESS_LEVELS, leads, (lead) => lead.awareness),
    origins: originRows,
  }
}

export interface FunnelVelocity {
  scheduleToVisit: number | null
  visitToNegotiation: number | null
  negotiationToClose: number | null
}

function averageTransition(
  history: LeadHistoryEntry[],
  period: DateRange,
  from: (lead: LeadHistoryEntry) => string | null,
  to: (lead: LeadHistoryEntry) => string | null,
): number | null {
  return average(
    history.flatMap((lead) => {
      const start = from(lead)
      const end = to(lead)
      return start && end && isInPeriod(end, period) ? [elapsedDays(start, end)] : []
    }),
  )
}

/** Tempo médio (dias) das passagens concluídas dentro do período. */
export function summarizeVelocity(history: LeadHistoryEntry[], period: DateRange): FunnelVelocity {
  return {
    scheduleToVisit: averageTransition(history, period, (l) => l.scheduledAt, (l) => l.visitedAt),
    visitToNegotiation: averageTransition(history, period, (l) => l.visitedAt, (l) => l.negotiationAt),
    negotiationToClose: averageTransition(history, period, (l) => l.negotiationAt, (l) => l.closedAt),
  }
}

export interface IdleLead {
  lead: LeadHistoryEntry
  idleMs: number
}

function idleLeads(history: LeadHistoryEntry[], now: Date, minIdleMs: number): IdleLead[] {
  return history
    .filter((lead) => !INACTIVE_STAGES.has(lead.stageId))
    .map((lead) => ({ lead, idleMs: now.getTime() - Date.parse(lead.lastContactAt ?? lead.createdAt) }))
    .filter((entry) => entry.idleMs > minIdleMs)
    .sort((a, b) => b.idleMs - a.idleMs)
}

/** Leads ativos sem contato há mais de {@link STALLED_DAYS} dias (do mais antigo para o mais recente). */
export function findStalledLeads(history: LeadHistoryEntry[], now: Date): IdleLead[] {
  return idleLeads(history, now, STALLED_DAYS * DAY_MS)
}

export function idleDays(idleMs: number): number {
  return Math.floor(idleMs / DAY_MS)
}

/** "38d 3h" */
export function formatIdleDuration(idleMs: number): string {
  return `${idleDays(idleMs)}d ${Math.floor((idleMs % DAY_MS) / HOUR_MS)}h`
}

export interface NoShowEntry {
  lead: LeadHistoryEntry
  reason: string
}

export interface HealthAlerts {
  conversionRisk: BrokerRankingRow[]
  cooling: IdleLead[]
  noShows: NoShowEntry[]
}

export function buildHealthAlerts(
  history: LeadHistoryEntry[],
  ranking: BrokerRankingRow[],
  period: DateRange,
  now: Date,
): HealthAlerts {
  const noShows = history
    .filter(
      (lead) =>
        (lead.stageId === 'visita-agendada' || lead.stageId === 'nao-compareceu') &&
        lead.visitedAt === null &&
        lead.visitScheduledFor !== null &&
        isInPeriod(lead.visitScheduledFor, period) &&
        Date.parse(lead.visitScheduledFor) < now.getTime(),
    )
    .sort((a, b) => (b.visitScheduledFor ?? '').localeCompare(a.visitScheduledFor ?? ''))
    .map((lead) => ({
      lead,
      reason: lead.stageId === 'nao-compareceu' ? 'Não compareceu' : 'Agendamento vencido',
    }))

  return {
    conversionRisk: ranking
      .filter((row) => row.diagnosis === 'ajuda')
      .sort((a, b) => b.totals.visits - a.totals.visits),
    cooling: idleLeads(
      history.filter((lead) => lead.temperature === 'quente'),
      now,
      COOLING_HOURS * HOUR_MS,
    ),
    noShows,
  }
}

export function buildManagerCsv(
  overview: BusinessOverview,
  ranking: BrokerRankingRow[],
  period: DateRange,
): string {
  const diagnosisLabels: Record<BrokerDiagnosis, string> = {
    alta: 'Alta Performance',
    ajuda: 'Precisa de Ajuda',
    estavel: 'Estável',
  }
  const decimal = (value: number | null) => (value === null ? '' : value.toFixed(1))
  return toCsv([
    ['Período', `${period.from} a ${period.to}`],
    ['Ticket médio fixo', FIXED_TICKET],
    [],
    ['Indicador', 'Valor'],
    ['VGV vendido', overview.soldVgv],
    ['VGV vendido (mês anterior)', overview.previousSoldVgv],
    ['VGV reservado', overview.reservedVgv],
    ['VGV em negociação', overview.negotiationVgv],
    ['Leads recebidos', overview.current.leads],
    ['Vendas', overview.current.sales],
    ['Delta de leads', overview.leadDelta],
    ['Taxa geral de conversão (%)', overview.conversionRate.toFixed(1)],
    [],
    [
      'Posição',
      'Corretor',
      'Leads',
      'Agendamentos',
      'Visitas',
      'Negociações',
      'Vendas',
      'Conv. visita → venda (%)',
      'Ticket médio',
      'Tempo médio (dias)',
      'Diagnóstico',
    ],
    ...ranking.map((row, index) => [
      index + 1,
      row.broker.name,
      row.totals.leads,
      row.totals.scheduled,
      row.totals.visits,
      row.totals.negotiation,
      row.totals.sales,
      decimal(row.visitConversion),
      row.averageTicket === null ? '' : Math.round(row.averageTicket),
      decimal(row.averageResponseDays),
      diagnosisLabels[row.diagnosis],
    ]),
  ])
}

export function stageLabel(stages: Stage[], stageId: string): string {
  return stages.find((stage) => stage.id === stageId)?.name ?? stageId
}
