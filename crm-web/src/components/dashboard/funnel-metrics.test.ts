import { describe, expect, it } from 'vitest'
import { dailyMetric } from '@/test/factories'
import { buildFunnelCsv, FUNNEL_LAYERS, summarizeFunnel } from './funnel-metrics'

/** Meu Funil: 6 camadas (recebidos → compraram) somadas no período. */
const PERIOD = { from: '2026-12-01', to: '2026-12-10' }

const METRICS = [
  dailyMetric({
    date: '2026-12-08',
    leadsReceived: 10,
    stagePassages: { 'conversa-iniciada': 4, retorno: 2, 'follow-up': 2, 'visita-agendada': 4 },
  }),
  dailyMetric({
    date: '2026-12-10',
    leadsReceived: 10,
    stagePassages: {
      'visita-realizada': 2,
      'proposta-apresentada': 1,
      'negociacao-pasta': 1,
      'venda-concluida': 1,
      // Etapas fora das camadas não contam.
      'tentativa-contato': 9,
    },
  }),
  dailyMetric({ date: '2026-11-30', leadsReceived: 99, stagePassages: { 'venda-concluida': 99 } }),
]

describe('Meu Funil', () => {
  it('as 6 camadas na ordem', () => {
    expect(FUNNEL_LAYERS.map((layer) => layer.label)).toEqual([
      'Leads Recebidos',
      'Leads em Contato',
      'Leads Agendados',
      'Leads Visitados',
      'Negociação/Pasta',
      'Compraram',
    ])
  })

  it('soma cada camada no período e calcula a conversão sobre a camada anterior', () => {
    const summary = summarizeFunnel(METRICS, PERIOD)

    expect(summary.layers.map((layer) => [layer.id, layer.count, layer.conversion])).toEqual([
      ['recebidos', 20, null],
      // Conversa Iniciada + Retorno + Follow-Up
      ['contato', 8, 40],
      ['agendados', 4, 50],
      ['visitados', 2, 50],
      ['negociacao', 2, 100],
      ['compraram', 1, 50],
    ])
    expect(summary).toMatchObject({ received: 20, sales: 1, negotiation: 2, overallRate: 5 })
  })

  it('camada anterior vazia: conversão sem valor (e não infinito)', () => {
    const summary = summarizeFunnel(
      [dailyMetric({ leadsReceived: 0, stagePassages: { 'venda-concluida': 1 } })],
      PERIOD,
    )
    expect(summary.layers.every((layer) => layer.conversion === null)).toBe(true)
    expect(summary.overallRate).toBe(0)
  })

  it('sem dados no período: tudo zero', () => {
    const summary = summarizeFunnel(METRICS, { from: '2027-01-01', to: '2027-01-31' })
    expect(summary).toMatchObject({ received: 0, sales: 0, negotiation: 0, overallRate: 0 })
  })

  it('CSV com o corretor, as camadas e o resumo', () => {
    const lines = buildFunnelCsv(summarizeFunnel(METRICS, PERIOD), PERIOD, 'Arthur Amaral').split('\r\n')

    expect(lines[1]).toBe('"Corretor";"Arthur Amaral"')
    expect(lines).toContain('"Leads Recebidos";"20";""')
    expect(lines).toContain('"Leads em Contato";"8";"40.0"')
    expect(lines).toContain('"Taxa geral (%)";"5.0"')
  })
})
