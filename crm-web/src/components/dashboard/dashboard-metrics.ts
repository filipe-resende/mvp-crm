import type { DashboardDailyMetric } from '../../types/dashboard'
import type { DateRange } from '../../types/date-range'
import type { Origin, Stage } from '../../types/pipeline'
import { toCsv } from '../../utils/download'

export const FORWARD_STAGE_ID = 'encaminhar'
export const SALE_STAGE_ID = 'venda-concluida'
export const LOST_STAGE_ID = 'lead-perdido'
const NEGOTIATION_STAGE_IDS = ['proposta-apresentada', 'negociacao-pasta']

export interface FunnelRow {
  id: string
  label: string
  count: number
  percent: number
  width: number
}

export interface DashboardSummary {
  totalLeads: number
  inProgress: number
  sales: number
  conversionRate: number
  inNegotiation: number
  hotLeads: number
  funnel: FunnelRow[]
  origins: FunnelRow[]
}

function sumRecord(target: Record<string, number>, source: Record<string, number>) {
  for (const [key, value] of Object.entries(source)) {
    target[key] = (target[key] ?? 0) + value
  }
}

function toPercent(value: number, base: number): number {
  return base > 0 ? (value / base) * 100 : 0
}

export function summarizeDashboard(
  daily: DashboardDailyMetric[],
  stages: Stage[],
  origins: Origin[],
  period: DateRange,
): DashboardSummary {
  const inPeriod = daily.filter(
    (day) => day.date >= period.from && day.date <= period.to,
  )
  const passages: Record<string, number> = {}
  const originLeads: Record<string, number> = {}
  let totalLeads = 0
  let hotLeads = 0

  for (const day of inPeriod) {
    totalLeads += day.leadsReceived
    hotLeads += day.hotLeads
    sumRecord(passages, day.stagePassages)
    sumRecord(originLeads, day.originLeads)
  }

  const sales = passages[SALE_STAGE_ID] ?? 0
  const lost = passages[LOST_STAGE_ID] ?? 0
  const funnelStages = stages.filter((stage) => stage.id !== FORWARD_STAGE_ID)
  const maxPassages = Math.max(
    totalLeads,
    ...funnelStages.map((stage) => passages[stage.id] ?? 0),
  )

  const funnel: FunnelRow[] = [
    { id: 'lead-recebido', label: 'Lead Recebido', count: totalLeads },
    ...funnelStages.map((stage) => ({
      id: stage.id,
      label: stage.name,
      count: passages[stage.id] ?? 0,
    })),
  ].map((row) => ({
    ...row,
    percent: toPercent(row.count, totalLeads),
    width: toPercent(row.count, maxPassages),
  }))

  const maxOrigin = Math.max(0, ...Object.values(originLeads))
  const originRows: FunnelRow[] = origins
    .map((origin) => ({
      id: origin.id,
      label: origin.name,
      count: originLeads[origin.id] ?? 0,
    }))
    .sort((a, b) => b.count - a.count)
    .map((row) => ({
      ...row,
      percent: toPercent(row.count, totalLeads),
      width: toPercent(row.count, maxOrigin),
    }))

  return {
    totalLeads,
    inProgress: Math.max(0, totalLeads - sales - lost),
    sales,
    conversionRate: toPercent(sales, totalLeads),
    inNegotiation: NEGOTIATION_STAGE_IDS.reduce(
      (sum, stageId) => sum + (passages[stageId] ?? 0),
      0,
    ),
    hotLeads,
    funnel,
    origins: originRows,
  }
}

export function buildDashboardCsv(
  summary: DashboardSummary,
  period: DateRange,
): string {
  return toCsv([
    ['Período', `${period.from} a ${period.to}`],
    [],
    ['Indicador', 'Valor'],
    ['Leads totais', summary.totalLeads],
    ['Em andamento', summary.inProgress],
    ['Vendas concluídas', summary.sales],
    ['Taxa de conversão geral (%)', summary.conversionRate.toFixed(1)],
    ['Em proposta/negociação', summary.inNegotiation],
    ['Leads quentes', summary.hotLeads],
    [],
    ['Etapa', 'Passagens', '% sobre leads recebidos'],
    ...summary.funnel.map((row) => [row.label, row.count, row.percent.toFixed(1)]),
    [],
    ['Origem', 'Leads', '% do total'],
    ...summary.origins.map((row) => [row.label, row.count, row.percent.toFixed(1)]),
  ])
}
