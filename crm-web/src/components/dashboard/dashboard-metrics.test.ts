import { describe, expect, it } from 'vitest'
import { dailyMetric, ORIGINS, STAGES } from '@/test/factories'
import { buildDashboardCsv, summarizeDashboard } from './dashboard-metrics'

/** Visão Geral: soma o diário da equipe no período. */
const PERIOD = { from: '2026-12-01', to: '2026-12-10' }

const DAILY = [
  dailyMetric({
    date: '2026-12-09',
    leadsReceived: 4,
    hotLeads: 2,
    stagePassages: { encaminhar: 4, 'tentativa-contato': 3, 'proposta-apresentada': 1, 'venda-concluida': 1 },
    originLeads: { 'meta-ads': 3, indicacao: 1 },
  }),
  dailyMetric({
    date: '2026-12-10',
    leadsReceived: 6,
    hotLeads: 1,
    stagePassages: { 'tentativa-contato': 2, 'negociacao-pasta': 2, 'lead-perdido': 2 },
    originLeads: { 'meta-ads': 4, 'site-forja': 2 },
  }),
  // Fora do período: não conta.
  dailyMetric({ date: '2026-11-30', leadsReceived: 50, hotLeads: 50, stagePassages: { 'venda-concluida': 50 } }),
]

describe('Visão Geral: indicadores', () => {
  it('soma só os dias do período', () => {
    const summary = summarizeDashboard(DAILY, STAGES, ORIGINS, PERIOD)

    expect(summary).toMatchObject({
      totalLeads: 10,
      hotLeads: 3,
      sales: 1,
      // 10 recebidos - 1 venda - 2 perdidos
      inProgress: 7,
      conversionRate: 10,
      // Proposta Apresentada + Negociação/Pasta
      inNegotiation: 3,
    })
  })

  it('os limites do período entram', () => {
    expect(summarizeDashboard(DAILY, STAGES, ORIGINS, { from: '2026-12-10', to: '2026-12-10' }).totalLeads).toBe(6)
    expect(summarizeDashboard(DAILY, STAGES, ORIGINS, { from: '2026-11-30', to: '2026-11-30' }).totalLeads).toBe(50)
  })

  it('sem dados tudo zera, sem divisão por zero', () => {
    const summary = summarizeDashboard([], STAGES, ORIGINS, PERIOD)
    expect(summary).toMatchObject({ totalLeads: 0, sales: 0, inProgress: 0, conversionRate: 0, hotLeads: 0 })
    expect(summary.funnel.every((row) => row.percent === 0 && row.width === 0)).toBe(true)
    expect(summary.origins.every((row) => row.count === 0 && row.width === 0)).toBe(true)
  })

  it('em andamento nunca fica negativo', () => {
    const summary = summarizeDashboard(
      [dailyMetric({ leadsReceived: 1, stagePassages: { 'venda-concluida': 2, 'lead-perdido': 1 } })],
      STAGES,
      ORIGINS,
      PERIOD,
    )
    expect(summary.inProgress).toBe(0)
  })
})

describe('Visão Geral: funil de passagens', () => {
  it('começa em Lead Recebido e segue as etapas, sem Encaminhar', () => {
    const { funnel } = summarizeDashboard(DAILY, STAGES, ORIGINS, PERIOD)

    expect(funnel).toHaveLength(15)
    expect(funnel[0]).toEqual({ id: 'lead-recebido', label: 'Lead Recebido', count: 10, percent: 100, width: 100 })
    expect(funnel.map((row) => row.id)).not.toContain('encaminhar')
    expect(funnel.find((row) => row.id === 'tentativa-contato')).toMatchObject({ count: 5, percent: 50, width: 50 })
    expect(funnel.find((row) => row.id === 'lead-perdido')).toMatchObject({ count: 2, percent: 20 })
  })

  it('a barra é proporcional ao maior número, mesmo quando uma etapa passa dos recebidos', () => {
    const { funnel } = summarizeDashboard(
      [dailyMetric({ leadsReceived: 2, stagePassages: { 'tentativa-contato': 4 } })],
      STAGES,
      ORIGINS,
      PERIOD,
    )
    expect(funnel[0]).toMatchObject({ count: 2, percent: 100, width: 50 })
    expect(funnel[1]).toMatchObject({ count: 4, percent: 200, width: 100 })
  })
})

describe('Visão Geral: origens', () => {
  it('todas as origens do catálogo, da maior para a menor', () => {
    const { origins } = summarizeDashboard(DAILY, STAGES, ORIGINS, PERIOD)

    expect(origins.map((row) => [row.id, row.count])).toEqual([
      ['meta-ads', 7],
      ['site-forja', 2],
      ['indicacao', 1],
      ['lead-mvp', 0],
    ])
    expect(origins[0]).toMatchObject({ percent: 70, width: 100 })
    expect(origins[1]?.width).toBeCloseTo((2 / 7) * 100)
  })

  it('origem fora do catálogo não aparece na lista', () => {
    const { origins } = summarizeDashboard(
      [dailyMetric({ leadsReceived: 1, originLeads: { 'origem-apagada': 1 } })],
      STAGES,
      ORIGINS,
      PERIOD,
    )
    expect(origins.map((row) => row.id)).not.toContain('origem-apagada')
  })
})

describe('Visão Geral: exportação', () => {
  it('CSV com período, indicadores, funil e origens', () => {
    const csv = buildDashboardCsv(summarizeDashboard(DAILY, STAGES, ORIGINS, PERIOD), PERIOD)
    const lines = csv.split('\r\n')

    expect(lines[0]).toBe('"Período";"2026-12-01 a 2026-12-10"')
    expect(lines).toContain('"Leads totais";"10"')
    expect(lines).toContain('"Taxa de conversão geral (%)";"10.0"')
    expect(lines).toContain('"Lead Recebido";"10";"100.0"')
    expect(lines).toContain('"Meta ADS";"7";"70.0"')
  })
})
