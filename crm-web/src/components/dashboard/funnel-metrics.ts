import type { DateRange } from '../../types/date-range'
import { toCsv } from '../../utils/download'

export interface FunnelSourceMetric {
  date: string
  leadsReceived: number
  stagePassages: Record<string, number>
}

interface FunnelLayerDefinition {
  id: string
  label: string
  cardTitle: string
  /** Etapas somadas na camada; `null` usa os leads recebidos no dia. */
  stageIds: string[] | null
}

export const FUNNEL_LAYERS: FunnelLayerDefinition[] = [
  { id: 'recebidos', label: 'Leads Recebidos', cardTitle: 'Leads recebidos', stageIds: null },
  {
    id: 'contato',
    label: 'Leads em Contato',
    cardTitle: 'Leads em contato',
    stageIds: ['conversa-iniciada', 'retorno', 'follow-up'],
  },
  {
    id: 'agendados',
    label: 'Leads Agendados',
    cardTitle: 'Leads agendados',
    stageIds: ['visita-agendada'],
  },
  {
    id: 'visitados',
    label: 'Leads Visitados',
    cardTitle: 'Leads visitados',
    stageIds: ['visita-realizada'],
  },
  {
    id: 'negociacao',
    label: 'Negociação/Pasta',
    cardTitle: 'Negociação / Pasta',
    stageIds: ['proposta-apresentada', 'negociacao-pasta'],
  },
  {
    id: 'compraram',
    label: 'Compraram',
    cardTitle: 'Compraram',
    stageIds: ['venda-concluida'],
  },
]

export interface FunnelLayer {
  id: string
  label: string
  cardTitle: string
  count: number
  /** Conversão em relação à camada anterior; `null` na primeira camada ou sem base. */
  conversion: number | null
}

export interface FunnelSummary {
  received: number
  sales: number
  negotiation: number
  overallRate: number
  layers: FunnelLayer[]
}

export function summarizeFunnel(
  metrics: FunnelSourceMetric[],
  period: DateRange,
): FunnelSummary {
  const totals = FUNNEL_LAYERS.map(() => 0)

  for (const day of metrics) {
    if (day.date < period.from || day.date > period.to) continue
    FUNNEL_LAYERS.forEach((layer, index) => {
      totals[index] += layer.stageIds
        ? layer.stageIds.reduce((sum, stageId) => sum + (day.stagePassages[stageId] ?? 0), 0)
        : day.leadsReceived
    })
  }

  const layers = FUNNEL_LAYERS.map((layer, index) => {
    const previous = index > 0 ? totals[index - 1] : 0
    return {
      id: layer.id,
      label: layer.label,
      cardTitle: layer.cardTitle,
      count: totals[index],
      conversion: index > 0 && previous > 0 ? (totals[index] / previous) * 100 : null,
    }
  })

  const received = totals[0]
  const sales = totals[totals.length - 1]

  return {
    received,
    sales,
    negotiation: totals[FUNNEL_LAYERS.findIndex((layer) => layer.id === 'negociacao')],
    overallRate: received > 0 ? (sales / received) * 100 : 0,
    layers,
  }
}

export function buildFunnelCsv(
  summary: FunnelSummary,
  period: DateRange,
  brokerLabel: string,
): string {
  return toCsv([
    ['Período', `${period.from} a ${period.to}`],
    ['Corretor', brokerLabel],
    [],
    ['Etapa', 'Quantidade', 'Conversão sobre a etapa anterior (%)'],
    ...summary.layers.map((layer) => [
      layer.label,
      layer.count,
      layer.conversion === null ? '' : layer.conversion.toFixed(1),
    ]),
    [],
    ['Resumo', 'Valor'],
    ['Leads recebidos', summary.received],
    ['Vendas fechadas', summary.sales],
    ['Taxa geral (%)', summary.overallRate.toFixed(1)],
    ['Negociação/Pasta', summary.negotiation],
  ])
}
