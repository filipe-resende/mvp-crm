import { describe, expect, it } from 'vitest'
import { BROKERS, brokerDailyMetric, dailyMetric, historyEntry, ORIGINS, STAGES } from '@/test/factories'
import type { LeadHistoryEntry } from '@/types/manager'
import {
  buildBrokerRanking,
  buildFunnelComparison,
  buildHealthAlerts,
  buildManagerCsv,
  buildTeamRanking,
  pickTeamAwards,
  COMPARISON_STAGES,
  findStalledLeads,
  FIXED_TICKET,
  formatIdleDuration,
  idleDays,
  previousMonthPeriod,
  stageLabel,
  summarizeBusiness,
  summarizeLeadQuality,
  summarizeVelocity,
} from './manager-metrics'

/** Painel do Gerente. Referência: 10/12/2026 às 10:00 em Brasília. */
const NOW = new Date('2026-12-10T13:00:00Z')
const DECEMBER = { from: '2026-12-01', to: '2026-12-31' }
const HOUR = 3_600_000
const DAY = 24 * HOUR

const at = (day: number, hour = 10, month = 12) =>
  `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00-03:00`

const lead = historyEntry
const ids = (leads: { lead: LeadHistoryEntry }[]) => leads.map((entry) => entry.lead.id)

describe('mês anterior para comparação', () => {
  it('volta um mês, ajustando o fim de meses mais curtos', () => {
    expect(previousMonthPeriod(DECEMBER)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(previousMonthPeriod({ from: '2026-03-01', to: '2026-03-31' })).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    })
    expect(previousMonthPeriod({ from: '2026-01-10', to: '2026-01-15' })).toEqual({
      from: '2025-12-10',
      to: '2025-12-15',
    })
  })
})

describe('visão de negócio (VGV)', () => {
  const daily = [
    dailyMetric({
      date: '2026-12-05',
      leadsReceived: 20,
      stagePassages: {
        'conversa-iniciada': 10,
        'visita-agendada': 6,
        'visita-realizada': 4,
        'proposta-apresentada': 2,
        'negociacao-pasta': 1,
        reserva: 2,
        'venda-concluida': 2,
      },
    }),
    dailyMetric({ date: '2026-11-05', leadsReceived: 10, stagePassages: { 'venda-concluida': 2 } }),
  ]

  it('soma o período, compara com o mês anterior e estima o VGV pelo ticket fixo', () => {
    const overview = summarizeBusiness(daily, DECEMBER)

    expect(overview.current).toEqual({
      leads: 20,
      conversation: 10,
      scheduled: 6,
      visits: 4,
      negotiation: 3,
      reservation: 2,
      sales: 2,
    })
    expect(overview.previous).toMatchObject({ leads: 10, sales: 2 })
    expect(overview).toMatchObject({
      soldVgv: 2 * FIXED_TICKET,
      previousSoldVgv: 2 * FIXED_TICKET,
      reservedVgv: 2 * FIXED_TICKET,
      negotiationVgv: 3 * FIXED_TICKET,
      leadDelta: 10,
      conversionRate: 10,
      // 10% agora contra 20% no mês anterior
      conversionDelta: -10,
    })
  })

  it('sem dados: tudo zero', () => {
    expect(summarizeBusiness([], DECEMBER)).toMatchObject({ soldVgv: 0, leadDelta: 0, conversionRate: 0, conversionDelta: 0 })
  })
})

describe('ranking de corretores', () => {
  const passages = (visits: number, sales: number) => ({ 'visita-realizada': visits, 'venda-concluida': sales })

  it('só entra quem teve atividade no período', () => {
    const ranking = buildBrokerRanking(
      [
        brokerDailyMetric({ brokerId: 'arthur-amaral', leadsReceived: 1 }),
        brokerDailyMetric({ brokerId: 'laura-muniz', date: '2026-11-01', leadsReceived: 5 }),
      ],
      BROKERS,
      [],
      DECEMBER,
    )
    expect(ranking.map((row) => row.broker.id)).toEqual(['arthur-amaral'])
  })

  it('diagnóstico pela conversão visita → venda', () => {
    const brokers = [
      { id: 'sem-visita', name: 'A', shortName: 'A' },
      { id: 'baixa', name: 'B', shortName: 'B' },
      { id: 'media', name: 'C', shortName: 'C' },
      { id: 'alta', name: 'D', shortName: 'D' },
    ]
    const ranking = buildBrokerRanking(
      [
        brokerDailyMetric({ brokerId: 'sem-visita', leadsReceived: 3 }),
        brokerDailyMetric({ brokerId: 'baixa', stagePassages: passages(10, 1) }),
        brokerDailyMetric({ brokerId: 'media', stagePassages: passages(4, 2) }),
        brokerDailyMetric({ brokerId: 'alta', stagePassages: passages(5, 3) }),
      ],
      brokers,
      [],
      DECEMBER,
    )
    const byId = Object.fromEntries(ranking.map((row) => [row.broker.id, row]))

    expect(byId['sem-visita']).toMatchObject({ visitConversion: null, diagnosis: 'estavel' })
    expect(byId.baixa).toMatchObject({ visitConversion: 10, diagnosis: 'ajuda' })
    expect(byId.media).toMatchObject({ visitConversion: 50, diagnosis: 'estavel' })
    expect(byId.alta).toMatchObject({ visitConversion: 60, diagnosis: 'alta' })
  })

  it('ordem: vendas, conversão, visitas, leads e nome', () => {
    const brokers = ['Eva', 'Davi', 'Carla', 'Bruno', 'Ana'].map((name) => ({ id: name, name, shortName: name }))
    const ranking = buildBrokerRanking(
      [
        brokerDailyMetric({ brokerId: 'Eva', stagePassages: passages(10, 2) }),
        brokerDailyMetric({ brokerId: 'Davi', stagePassages: passages(2, 1) }),
        brokerDailyMetric({ brokerId: 'Carla', stagePassages: passages(4, 1) }),
        brokerDailyMetric({ brokerId: 'Bruno', leadsReceived: 9, stagePassages: passages(4, 1) }),
        brokerDailyMetric({ brokerId: 'Ana', leadsReceived: 9, stagePassages: passages(4, 1) }),
      ],
      brokers,
      [],
      DECEMBER,
    )
    expect(ranking.map((row) => row.broker.name)).toEqual(['Eva', 'Davi', 'Ana', 'Bruno', 'Carla'])
  })

  it('ticket médio e tempo de resposta vêm do histórico do corretor', () => {
    const [row] = buildBrokerRanking(
      [brokerDailyMetric({ brokerId: 'arthur-amaral', leadsReceived: 2 })],
      BROKERS,
      [
        lead({ brokerId: 'arthur-amaral', saleValue: 500_000, createdAt: at(1), firstContactAt: at(2) }),
        lead({ brokerId: 'arthur-amaral', saleValue: 700_000, createdAt: at(1), firstContactAt: at(4) }),
        lead({ brokerId: 'arthur-amaral', saleValue: null, firstContactAt: null }),
        lead({ brokerId: 'laura-muniz', saleValue: 9_000_000 }),
      ],
      DECEMBER,
    )
    expect(row).toMatchObject({ averageTicket: 600_000, averageResponseDays: 2 })
  })

  it('sem histórico: ticket e tempo de resposta vazios', () => {
    const [row] = buildBrokerRanking([brokerDailyMetric({ leadsReceived: 1 })], BROKERS, [], DECEMBER)
    expect(row).toMatchObject({ averageTicket: null, averageResponseDays: null })
  })
})

describe('ranking por equipe', () => {
  const passages = (visits: number, sales: number) => ({ 'visita-realizada': visits, 'venda-concluida': sales })
  const team = (id: string) => ({ id, name: `Equipe ${id}` })

  it('soma os corretores da equipe e calcula as conversões', () => {
    const [row, ...rest] = buildTeamRanking(
      [
        brokerDailyMetric({ brokerId: 'arthur-amaral', leadsReceived: 6, stagePassages: passages(3, 1) }),
        brokerDailyMetric({ brokerId: 'laura-muniz', leadsReceived: 4, stagePassages: passages(1, 1) }),
        brokerDailyMetric({ brokerId: 'laura-muniz', date: '2026-11-01', leadsReceived: 50 }),
      ],
      BROKERS,
      [team('9'), team('15')],
      DECEMBER,
    )
    expect(rest).toEqual([])
    expect(row).toMatchObject({
      team: { id: '9' },
      activeBrokers: 2,
      totals: { leads: 10, visits: 4, sales: 2 },
      leadConversion: 20,
      visitConversion: 50,
    })
  })

  it('corretor sem equipe e equipe fora da lista ficam de fora', () => {
    const ranking = buildTeamRanking(
      [
        brokerDailyMetric({ brokerId: 'sem-equipe', leadsReceived: 3 }),
        brokerDailyMetric({ brokerId: 'vitor-oliveira', leadsReceived: 3 }),
      ],
      [...BROKERS, { id: 'sem-equipe', name: 'X', shortName: 'X', managerId: null }],
      [team('9')],
      DECEMBER,
    )
    expect(ranking).toEqual([])
  })

  it('ordem: vendas, visitas, conversão e nome', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    const brokers = ids.map((id) => ({ id, name: id, shortName: id, managerId: id }))
    const ranking = buildTeamRanking(
      [
        brokerDailyMetric({ brokerId: 'a', stagePassages: passages(2, 1) }),
        brokerDailyMetric({ brokerId: 'b', stagePassages: passages(9, 3) }),
        brokerDailyMetric({ brokerId: 'c', stagePassages: passages(5, 1) }),
        brokerDailyMetric({ brokerId: 'd', stagePassages: passages(5, 1) }),
        brokerDailyMetric({ brokerId: 'e', stagePassages: passages(1, 0) }),
        brokerDailyMetric({ brokerId: 'f', leadsReceived: 1 }),
      ],
      brokers,
      ids.map(team),
      DECEMBER,
    )
    expect(ranking.map((row) => row.team.id)).toEqual(['b', 'c', 'd', 'a', 'e', 'f'])
  })

  it('troféus: vendas, visitas e conversão com o mínimo de visitas', () => {
    const ids = ['a', 'b', 'c']
    const brokers = ids.map((id) => ({ id, name: id, shortName: id, managerId: id }))
    const ranking = buildTeamRanking(
      [
        brokerDailyMetric({ brokerId: 'a', stagePassages: passages(10, 3) }),
        brokerDailyMetric({ brokerId: 'b', stagePassages: passages(4, 2) }),
        // 1 visita, 1 venda: 100%, mas não disputa o troféu de conversão.
        brokerDailyMetric({ brokerId: 'c', stagePassages: passages(1, 1) }),
      ],
      brokers,
      ids.map(team),
      DECEMBER,
    )
    const awards = Object.fromEntries(pickTeamAwards(ranking).map((award) => [award.id, award]))

    expect(awards.vendas).toMatchObject({ winner: { team: { id: 'a' } }, value: 3 })
    expect(awards.visitas).toMatchObject({ winner: { team: { id: 'a' } }, value: 10 })
    expect(awards.conversao).toMatchObject({ winner: { team: { id: 'b' } }, value: 50 })
  })

  it('troféu sem vencedora quando ninguém pontuou', () => {
    expect(pickTeamAwards([]).every((award) => award.winner === null)).toBe(true)
  })
})

describe('funil comparativo (equipe × corretor A × corretor B)', () => {
  it('6 etapas, com Reserva somada a Venda Concluída no fechamento', () => {
    const comparison = buildFunnelComparison(
      [dailyMetric({ leadsReceived: 20, stagePassages: { 'conversa-iniciada': 8, reserva: 2, 'venda-concluida': 1 } })],
      [
        brokerDailyMetric({ brokerId: 'arthur-amaral', leadsReceived: 7, stagePassages: { 'venda-concluida': 1 } }),
        brokerDailyMetric({ brokerId: 'laura-muniz', leadsReceived: 3, stagePassages: { reserva: 2 } }),
        brokerDailyMetric({ brokerId: 'arthur-amaral', date: '2026-11-01', leadsReceived: 99 }),
      ],
      'arthur-amaral',
      'laura-muniz',
      DECEMBER,
    )

    expect(comparison.map((stage) => stage.definition.id)).toEqual(COMPARISON_STAGES.map((stage) => stage.id))
    expect(comparison.map((stage) => [stage.team, stage.brokerA, stage.brokerB])).toEqual([
      [20, 7, 3],
      [8, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [3, 1, 2],
    ])
  })

  it('corretor sem dados (ou nenhum escolhido) fica zerado', () => {
    const comparison = buildFunnelComparison([], [], '', 'laura-muniz', DECEMBER)
    expect(comparison.every((stage) => stage.brokerA === 0 && stage.brokerB === 0)).toBe(true)
  })
})

describe('qualidade dos leads', () => {
  const history = [
    lead({ id: '1', createdAt: at(2), temperature: 'quente', awareness: 'NC1', originId: 'meta-ads' }),
    lead({ id: '2', createdAt: at(3), temperature: 'quente', awareness: 'NC3', originId: 'meta-ads' }),
    lead({
      id: '3',
      createdAt: at(4),
      temperature: 'frio',
      awareness: 'NC0',
      originId: 'indicacao',
      visitedAt: at(6),
      closedAt: at(8),
    }),
    lead({ id: '4', createdAt: at(4), temperature: 'morno', awareness: 'NC1', originId: 'meta-ads', visitedAt: at(5) }),
    // Entrou antes do período.
    lead({ id: '5', createdAt: at(20, 10, 11), temperature: 'frio' }),
  ]

  it('temperatura e consciência dos leads que entraram no período', () => {
    const quality = summarizeLeadQuality(history, ORIGINS, DECEMBER)

    expect(quality.total).toBe(4)
    expect(quality.temperatures).toEqual([
      { key: 'quente', count: 2, percent: 50 },
      { key: 'morno', count: 1, percent: 25 },
      { key: 'frio', count: 1, percent: 25 },
    ])
    expect(quality.awareness.map((row) => [row.key, row.count])).toEqual([
      ['NC0', 1],
      ['NC1', 2],
      ['NC2', 0],
      ['NC3', 1],
    ])
  })

  it('origens com lead, da maior conversão para a menor', () => {
    const { origins } = summarizeLeadQuality(history, ORIGINS, DECEMBER)
    expect(origins.map((row) => [row.origin.id, row.leads, row.visits, row.sales, row.conversion])).toEqual([
      ['indicacao', 1, 1, 1, 100],
      ['meta-ads', 3, 1, 0, 0],
    ])
  })

  it('período vazio: percentuais zerados', () => {
    const quality = summarizeLeadQuality(history, ORIGINS, { from: '2027-01-01', to: '2027-01-31' })
    expect(quality.total).toBe(0)
    expect(quality.temperatures.every((row) => row.percent === 0)).toBe(true)
    expect(quality.origins).toEqual([])
  })
})

describe('velocidade do funil', () => {
  it('média em dias das passagens que terminaram no período', () => {
    const velocity = summarizeVelocity(
      [
        lead({ scheduledAt: at(1), visitedAt: at(3), negotiationAt: at(6), closedAt: at(10) }),
        lead({ scheduledAt: at(2), visitedAt: at(6) }),
        // Visita em novembro: fora do período.
        lead({ scheduledAt: at(1, 10, 11), visitedAt: at(20, 10, 11) }),
      ],
      DECEMBER,
    )
    expect(velocity).toEqual({ scheduleToVisit: 3, visitToNegotiation: 3, negotiationToClose: 4 })
  })

  it('sem passagens: sem média', () => {
    expect(summarizeVelocity([lead()], DECEMBER)).toEqual({
      scheduleToVisit: null,
      visitToNegotiation: null,
      negotiationToClose: null,
    })
  })
})

describe('leads parados e alertas de saúde', () => {
  it('parados: ativos há mais de 5 dias sem contato, do mais antigo ao mais recente', () => {
    const stalled = findStalledLeads(
      [
        lead({ id: 'seis-dias', createdAt: at(4, 9) }),
        lead({ id: 'nove-dias', createdAt: at(1) }),
        lead({ id: 'recente', createdAt: at(8) }),
        lead({ id: 'vendido', createdAt: at(1), stageId: 'venda-concluida' }),
        lead({ id: 'reservado', createdAt: at(1), stageId: 'reserva' }),
        lead({ id: 'perdido', createdAt: at(1), stageId: 'lead-perdido' }),
      ],
      NOW,
    )
    expect(ids(stalled)).toEqual(['nove-dias', 'seis-dias'])
  })

  it('duração parada em dias e horas', () => {
    expect(idleDays(38 * DAY + 3 * HOUR)).toBe(38)
    expect(formatIdleDuration(38 * DAY + 3 * HOUR + 59 * 60_000)).toBe('38d 3h')
    expect(formatIdleDuration(0)).toBe('0d 0h')
  })

  it('no-show: visita marcada no período, já passou e não foi realizada', () => {
    const alerts = buildHealthAlerts(
      [
        lead({ id: 'vencida', stageId: 'visita-agendada', visitScheduledFor: at(8, 15) }),
        lead({ id: 'faltou', stageId: 'nao-compareceu', visitScheduledFor: at(9, 15) }),
        lead({ id: 'futura', stageId: 'visita-agendada', visitScheduledFor: at(12, 15) }),
        lead({ id: 'realizada', stageId: 'visita-agendada', visitScheduledFor: at(8), visitedAt: at(8) }),
        lead({ id: 'novembro', stageId: 'nao-compareceu', visitScheduledFor: at(20, 10, 11) }),
        lead({ id: 'outra-etapa', stageId: 'retorno', visitScheduledFor: at(8) }),
      ],
      [],
      DECEMBER,
      NOW,
    )
    expect(alerts.noShows.map((entry) => [entry.lead.id, entry.reason])).toEqual([
      ['faltou', 'Não compareceu'],
      ['vencida', 'Agendamento vencido'],
    ])
  })

  it('esfriando: lead quente ativo sem contato há mais de 24 h', () => {
    const alerts = buildHealthAlerts(
      [
        lead({ id: 'quente-2d', temperature: 'quente', createdAt: at(8) }),
        lead({ id: 'quente-hoje', temperature: 'quente', createdAt: at(9, 11) }),
        lead({ id: 'morno-5d', temperature: 'morno', createdAt: at(5) }),
        lead({ id: 'quente-vendido', temperature: 'quente', createdAt: at(1), stageId: 'venda-concluida' }),
      ],
      [],
      DECEMBER,
      NOW,
    )
    expect(ids(alerts.cooling)).toEqual(['quente-2d'])
  })

  it('risco de conversão: corretores que precisam de ajuda, com mais visitas primeiro', () => {
    const ranking = buildBrokerRanking(
      [
        brokerDailyMetric({ brokerId: 'arthur-amaral', stagePassages: { 'visita-realizada': 5 } }),
        brokerDailyMetric({ brokerId: 'laura-muniz', stagePassages: { 'visita-realizada': 9 } }),
        brokerDailyMetric({
          brokerId: 'vitor-oliveira',
          stagePassages: { 'visita-realizada': 2, 'venda-concluida': 2 },
        }),
      ],
      BROKERS,
      [],
      DECEMBER,
    )
    const alerts = buildHealthAlerts([], ranking, DECEMBER, NOW)
    expect(alerts.conversionRisk.map((row) => row.broker.id)).toEqual(['laura-muniz', 'arthur-amaral'])
  })
})

describe('exportação e rótulos', () => {
  it('CSV do painel com VGV e ranking', () => {
    const daily = [dailyMetric({ leadsReceived: 10, stagePassages: { 'venda-concluida': 1, 'visita-realizada': 2 } })]
    const ranking = buildBrokerRanking(
      [brokerDailyMetric({ stagePassages: { 'visita-realizada': 2, 'venda-concluida': 1 } })],
      BROKERS,
      [],
      DECEMBER,
    )
    const lines = buildManagerCsv(summarizeBusiness(daily, DECEMBER), ranking, DECEMBER).split('\r\n')

    expect(lines).toContain('"Ticket médio fixo";"600000"')
    expect(lines).toContain('"VGV vendido";"600000"')
    expect(lines).toContain('"Taxa geral de conversão (%)";"10.0"')
    expect(lines).toContain('"1";"Arthur Amaral";"0";"0";"2";"0";"1";"50.0";"";"";"Estável"')
  })

  it('nome da etapa, ou o id quando não existe', () => {
    expect(stageLabel(STAGES, 'reserva')).toBe('Reserva')
    expect(stageLabel(STAGES, 'etapa-x')).toBe('etapa-x')
  })
})
