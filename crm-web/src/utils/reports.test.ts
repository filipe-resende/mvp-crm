import { describe, expect, it } from 'vitest'
import { BROKERS, historyEntry, ORIGINS, queueItem, STAGES } from '@/test/factories'
import type { LeadHistoryEntry } from '@/types/manager'
import type { BrokerReportRow, ReportKpis } from '@/types/reports'
import {
  ALL_BROKERS,
  ALL_ORIGINS,
  buildAxisTicks,
  buildBrokerRows,
  buildClassicCsv,
  buildDailyVolume,
  buildDistributionCsvLines,
  buildFunnel,
  buildFunnelCsvLines,
  buildInsights,
  buildLookups,
  buildManagerCsv,
  buildOriginDistribution,
  buildRankingCsvLines,
  buildRegionDistribution,
  buildStageReport,
  buildStalledCsvLines,
  cleanBrokerName,
  describePeriod,
  filterLeads,
  filterOverdueQueue,
  findBottleneck,
  findOldestStalledLeads,
  formatDayMonth,
  formatElapsed,
  formatPercentage,
  formatStageAverage,
  FORWARDED,
  getRiskBadge,
  getStageActionTip,
  groupStalledByBroker,
  idleDays,
  idleMs,
  isActiveLead,
  isInRange,
  isOverdue,
  isStalled,
  matchesOrigin,
  META_ADS_ALL,
  NO_BROKER_LABEL,
  NO_REGION_LABEL,
  pickAxisLabels,
  ratio,
  resolvePeriodRange,
  shiftIsoDate,
  sortByCommercialResult,
  sortByTeamHealth,
  summarizeKpis,
  toLeadDetailRows,
  toLeadRows,
  toQueueRows,
} from './reports'

/** Referência dos testes: 10/12/2026 às 10:00 em Brasília. */
const NOW = new Date('2026-12-10T13:00:00Z')
const TODAY = '2026-12-10'
const HOUR = 3_600_000
const DAY = 24 * HOUR

/** Horário de Brasília no formato que a API devolve. */
const at = (day: number, hour = 10, minute = 0) =>
  `2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00-03:00`

const lead = historyEntry
const ids = (leads: LeadHistoryEntry[]) => leads.map((l) => l.id)

function row(overrides: Partial<BrokerReportRow>): BrokerReportRow {
  return {
    brokerId: 'x',
    name: 'X',
    leads: 0,
    active: 0,
    visits: 0,
    sales: 0,
    conversion: 0,
    firstContactMs: null,
    stalled: 0,
    atRisk: 0,
    ...overrides,
  }
}

describe('formatação', () => {
  it('percentual com até uma casa e vírgula', () => {
    expect(formatPercentage(0)).toBe('0%')
    expect(formatPercentage(1.6)).toBe('1,6%')
    expect(formatPercentage(33.333)).toBe('33,3%')
    expect(formatPercentage(745.5)).toBe('745,5%')
  })

  it('razão sem base é zero', () => {
    expect(ratio(3, 0)).toBe(0)
    expect(ratio(1, 4)).toBe(25)
    expect(ratio(0, 4)).toBe(0)
  })

  it('tempo decorrido em dias, horas ou minutos', () => {
    expect(formatElapsed(null)).toBe('—')
    expect(formatElapsed(0)).toBe('0 min')
    expect(formatElapsed(-5 * HOUR)).toBe('0 min')
    expect(formatElapsed(15 * 60_000)).toBe('15 min')
    expect(formatElapsed(16 * HOUR + 12 * 60_000)).toBe('16h 12m')
    expect(formatElapsed(3 * DAY)).toBe('3d')
    expect(formatElapsed(3 * DAY + HOUR)).toBe('3d 1h')
  })

  it('média de permanência na etapa', () => {
    expect(formatStageAverage(null)).toBe('< 1 hora')
    expect(formatStageAverage(30 * 60_000)).toBe('< 1 hora')
    expect(formatStageAverage(HOUR)).toBe('1 hora')
    expect(formatStageAverage(5 * HOUR)).toBe('5 horas')
    expect(formatStageAverage(DAY)).toBe('1 dia')
    expect(formatStageAverage(12 * DAY)).toBe('12 dias')
  })

  it('tira o CRECI do nome do corretor', () => {
    expect(cleanBrokerName('Arthur Amaral (CRECI 12.345)')).toBe('Arthur Amaral')
    expect(cleanBrokerName('Laura Muniz (creci-MG 1)')).toBe('Laura Muniz')
    expect(cleanBrokerName('Vitor Oliveira')).toBe('Vitor Oliveira')
  })

  it('dia/mês do eixo do gráfico', () => {
    expect(formatDayMonth('2026-12-05')).toBe('05/12')
  })

  it('descrição do período e dica por etapa', () => {
    expect(describePeriod('tudo')).toBe('Todo o histórico')
    expect(describePeriod('personalizado')).toBe('Período personalizado')
    expect(getStageActionTip('visita-agendada')).toMatch(/Confirmar as visitas/)
    expect(getStageActionTip('etapa-nova')).toBe('Revisar os leads da etapa com a equipe na reunião diária.')
  })
})

describe('período', () => {
  const custom = { from: '2026-11-01', to: '2026-11-15' }

  it('soma dias atravessando mês, ano e fevereiro de ano bissexto', () => {
    expect(shiftIsoDate('2026-03-01', -1)).toBe('2026-02-28')
    expect(shiftIsoDate('2028-03-01', -1)).toBe('2028-02-29')
    expect(shiftIsoDate('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('cada opção de período vira o intervalo certo, contando hoje', () => {
    expect(resolvePeriodRange('hoje', TODAY, custom)).toEqual({ from: TODAY, to: TODAY })
    expect(resolvePeriodRange('7d', TODAY, custom)).toEqual({ from: '2026-12-04', to: TODAY })
    expect(resolvePeriodRange('30d', TODAY, custom)).toEqual({ from: '2026-11-11', to: TODAY })
    expect(resolvePeriodRange('mes', TODAY, custom)).toEqual({ from: '2026-12-01', to: TODAY })
    expect(resolvePeriodRange('tudo', TODAY, custom)).toBeNull()
    expect(resolvePeriodRange('personalizado', TODAY, custom)).toEqual(custom)
  })

  it('personalizado com as datas trocadas é corrigido', () => {
    expect(resolvePeriodRange('personalizado', TODAY, { from: '2026-11-15', to: '2026-11-01' })).toEqual(custom)
  })

  it('a data vale no fuso de Brasília e os limites entram', () => {
    const range = { from: '2026-12-04', to: TODAY }
    expect(isInRange(at(4, 0, 0), range)).toBe(true)
    expect(isInRange(at(10, 23, 59), range)).toBe(true)
    expect(isInRange(at(3, 23, 59), range)).toBe(false)
    expect(isInRange(at(11, 0, 0).replace('-12-11', '-12-11'), range)).toBe(false)
    expect(isInRange(at(1), null)).toBe(true)
  })
})

describe('filtros dos relatórios', () => {
  it('origem: todas, todo o Meta ADS, encaminhados ou uma origem', () => {
    const meta = lead({ originId: 'meta-ads' })
    const mvp = lead({ originId: 'lead-mvp' })
    const indicacao = lead({ originId: 'indicacao', redistributed: true })

    expect([meta, mvp, indicacao].every((l) => matchesOrigin(l, ALL_ORIGINS))).toBe(true)
    expect([meta, mvp, indicacao].map((l) => matchesOrigin(l, META_ADS_ALL))).toEqual([true, true, false])
    expect([meta, mvp, indicacao].map((l) => matchesOrigin(l, FORWARDED))).toEqual([false, false, true])
    expect([meta, mvp, indicacao].map((l) => matchesOrigin(l, 'indicacao'))).toEqual([false, false, true])
  })

  it('período, corretor e origem combinados', () => {
    const leads = [
      lead({ id: 'a', brokerId: 'arthur-amaral', createdAt: at(8), originId: 'meta-ads' }),
      lead({ id: 'b', brokerId: 'laura-muniz', createdAt: at(9), originId: 'indicacao' }),
      lead({ id: 'c', brokerId: 'arthur-amaral', createdAt: '2026-11-01T10:00:00-03:00', originId: 'meta-ads' }),
      lead({ id: 'd', brokerId: null, createdAt: at(10), originId: 'meta-ads' }),
    ]
    const range = { from: '2026-12-01', to: TODAY }

    expect(ids(filterLeads(leads, { range, brokerId: ALL_BROKERS, originFilter: ALL_ORIGINS }))).toEqual(['a', 'b', 'd'])
    expect(ids(filterLeads(leads, { range: null, brokerId: ALL_BROKERS, originFilter: ALL_ORIGINS }))).toHaveLength(4)
    expect(ids(filterLeads(leads, { range, brokerId: 'arthur-amaral', originFilter: ALL_ORIGINS }))).toEqual(['a'])
    expect(ids(filterLeads(leads, { range, brokerId: ALL_BROKERS, originFilter: 'meta-ads' }))).toEqual(['a', 'd'])
    expect(ids(filterLeads(leads, { range, brokerId: 'laura-muniz', originFilter: 'meta-ads' }))).toEqual([])
  })
})

describe('lead ativo, parado e em risco', () => {
  it('venda concluída e lead perdido não são ativos', () => {
    expect(isActiveLead(lead({ stageId: 'reserva' }))).toBe(true)
    expect(isActiveLead(lead({ stageId: 'venda-concluida' }))).toBe(false)
    expect(isActiveLead(lead({ stageId: 'lead-perdido' }))).toBe(false)
  })

  it('o tempo parado conta do último contato ou, sem contato, da entrada', () => {
    expect(idleMs(lead({ createdAt: at(8) }), NOW)).toBe(2 * DAY)
    expect(idleMs(lead({ createdAt: at(1), lastContactAt: at(9) }), NOW)).toBe(DAY)
    expect(idleDays(lead({ createdAt: at(8, 11) }), NOW)).toBe(1)
    expect(idleDays(lead({ createdAt: at(11) }), NOW)).toBe(0)
  })

  it('parado é mais de 5 dias sem contato (5 dias exatos ainda não)', () => {
    expect(isStalled(lead({ createdAt: at(5, 10) }), NOW)).toBe(false)
    expect(isStalled(lead({ createdAt: at(5, 9, 59) }), NOW)).toBe(true)
    expect(isStalled(lead({ createdAt: at(1), lastContactAt: at(8) }), NOW)).toBe(false)
    expect(isStalled(lead({ createdAt: at(1), stageId: 'venda-concluida' }), NOW)).toBe(false)
  })
})

describe('follow-ups vencidos', () => {
  it('vencido é o pendente com vencimento antes de hoje', () => {
    expect(isOverdue(queueItem({ dueDate: '2026-12-09' }), TODAY)).toBe(true)
    expect(isOverdue(queueItem({ dueDate: TODAY }), TODAY)).toBe(false)
    expect(isOverdue(queueItem({ dueDate: null }), TODAY)).toBe(false)
    expect(isOverdue(queueItem({ dueDate: '2026-12-01', completedAt: at(2) }), TODAY)).toBe(false)
  })

  it('filtra os vencidos pelo corretor', () => {
    const queue = [
      queueItem({ id: '1', dueDate: '2026-12-01', brokerId: 'arthur-amaral' }),
      queueItem({ id: '2', dueDate: '2026-12-02', brokerId: 'laura-muniz' }),
      queueItem({ id: '3', dueDate: TODAY, brokerId: 'arthur-amaral' }),
    ]
    expect(filterOverdueQueue(queue, TODAY, ALL_BROKERS).map((i) => i.id)).toEqual(['1', '2'])
    expect(filterOverdueQueue(queue, TODAY, 'arthur-amaral').map((i) => i.id)).toEqual(['1'])
  })
})

describe('KPIs', () => {
  it('conta volume, ativos, vendas, perdas, visitas, no-show, parados e follow-ups', () => {
    const kpis = summarizeKpis(
      [
        lead({ id: 'a', createdAt: at(9) }),
        lead({ id: 'b', createdAt: at(1) }),
        lead({ id: 'c', stageId: 'venda-concluida', createdAt: at(1), closedAt: at(3), visitedAt: at(2) }),
        lead({ id: 'd', stageId: 'venda-concluida', createdAt: at(1), closedAt: at(6), visitedAt: at(4) }),
        lead({ id: 'e', stageId: 'lead-perdido', createdAt: at(1) }),
        lead({ id: 'f', stageId: 'nao-compareceu', createdAt: at(9), visitScheduledFor: at(9, 15) }),
        lead({ id: 'g', stageId: 'visita-agendada', createdAt: at(9), visitScheduledFor: at(12, 15) }),
      ],
      3,
      NOW,
    )

    expect(kpis).toEqual<ReportKpis>({
      leads: 7,
      active: 4,
      sales: 2,
      lost: 1,
      visitsScheduled: 2,
      visitsDone: 2,
      noShows: 1,
      stalled: 1,
      overdueFollowUps: 3,
      // (2 dias + 5 dias) / 2 = 3,5 → 4
      averageDaysToSale: 4,
    })
  })

  it('sem leads tudo é zero e o tempo até a venda fica vazio', () => {
    expect(summarizeKpis([], 0, NOW)).toMatchObject({ leads: 0, active: 0, sales: 0, averageDaysToSale: null })
  })

  it('venda sem data de fechamento não entra na média', () => {
    expect(summarizeKpis([lead({ stageId: 'venda-concluida', closedAt: null })], 0, NOW).averageDaysToSale).toBeNull()
  })
})

describe('funil clássico', () => {
  const leads = [
    lead({ id: '1', stageId: 'encaminhar' }),
    lead({ id: '2', stageId: 'encaminhar' }),
    lead({ id: '3', stageId: 'encaminhar' }),
    lead({ id: '4', stageId: 'encaminhar' }),
    lead({ id: '5', stageId: 'tentativa-contato' }),
    lead({ id: '6', stageId: 'tentativa-contato' }),
    lead({ id: '7', stageId: 'venda-concluida' }),
    lead({ id: '8', stageId: 'lead-perdido' }),
  ]

  it('tem 14 etapas, sem Lead Perdido, na ordem do catálogo', () => {
    const funnel = buildFunnel(leads, STAGES)
    expect(funnel).toHaveLength(14)
    expect(funnel.map((r) => r.stage.id)).not.toContain('lead-perdido')
    expect(funnel[0]?.stage.id).toBe('encaminhar')
  })

  it('participação sobre o total (perdidos inclusos), conversão sobre a etapa anterior e barra sobre a maior', () => {
    const funnel = buildFunnel(leads, STAGES)
    const [encaminhar, tentativa, conversa] = funnel

    expect(encaminhar).toMatchObject({ count: 4, share: 50, conversion: null, barWidth: 100 })
    expect(tentativa).toMatchObject({ count: 2, share: 25, conversion: 50, barWidth: 50 })
    expect(conversa).toMatchObject({ count: 0, share: 0, conversion: 0, barWidth: 0 })
    // Venda depois de Reserva vazia: conversão sem base é zero.
    expect(funnel.find((r) => r.stage.id === 'venda-concluida')).toMatchObject({ count: 1, conversion: 0 })
  })

  it('sem leads não divide por zero', () => {
    expect(buildFunnel([], STAGES).every((r) => r.share === 0 && r.barWidth === 0)).toBe(true)
  })
})

describe('desempenho por corretor', () => {
  const brokers = [
    { id: 'arthur-amaral', name: 'Arthur Amaral (CRECI 1)', shortName: 'Arthur', managerId: '9' },
    { id: 'laura-muniz', name: 'Laura Muniz', shortName: 'Laura', managerId: '9' },
  ]
  const leads = [
    // Venda: 1º contato em 2 h.
    lead({
      id: 'a',
      brokerId: 'arthur-amaral',
      stageId: 'venda-concluida',
      createdAt: at(1, 10),
      firstContactAt: at(1, 12),
      visitedAt: at(3),
      closedAt: at(5),
    }),
    // Sem contato há 9 dias: parado e em risco.
    lead({ id: 'b', brokerId: 'arthur-amaral', stageId: 'tentativa-contato', createdAt: at(1, 10) }),
    // 1º contato em 1 h; último há 6 dias: parado, mas ainda não em risco.
    lead({
      id: 'c',
      brokerId: 'arthur-amaral',
      stageId: 'retorno',
      createdAt: at(4, 8),
      firstContactAt: at(4, 9),
      lastContactAt: at(4, 9),
    }),
    lead({ id: 'd', brokerId: null, createdAt: at(1) }),
  ]

  it('uma linha por corretor, mesmo sem leads; lead sem corretor não entra', () => {
    const rows = buildBrokerRows(leads, brokers, NOW)

    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual<BrokerReportRow>({
      brokerId: 'arthur-amaral',
      name: 'Arthur Amaral',
      leads: 3,
      active: 2,
      visits: 1,
      sales: 1,
      conversion: (1 / 3) * 100,
      firstContactMs: 1.5 * HOUR,
      stalled: 2,
      atRisk: 1,
    })
    expect(rows[1]).toMatchObject({ brokerId: 'laura-muniz', leads: 0, conversion: 0, firstContactMs: null })
  })

  it('ranking clássico: vendas, depois visitas, leads e nome', () => {
    const sorted = sortByCommercialResult([
      row({ name: 'Bruno', sales: 1, visits: 2, leads: 5 }),
      row({ name: 'Ana', sales: 1, visits: 2, leads: 5 }),
      row({ name: 'Carla', sales: 1, visits: 2, leads: 9 }),
      row({ name: 'Davi', sales: 1, visits: 3, leads: 1 }),
      row({ name: 'Eva', sales: 2, visits: 0, leads: 1 }),
    ])
    expect(sorted.map((r) => r.name)).toEqual(['Eva', 'Davi', 'Carla', 'Ana', 'Bruno'])
  })

  it('performance gerencial: vendas, depois quem tem menos parados, depois nome', () => {
    const input = [
      row({ name: 'Bruno', sales: 1, stalled: 3 }),
      row({ name: 'Ana', sales: 1, stalled: 3 }),
      row({ name: 'Carla', sales: 1, stalled: 0 }),
      row({ name: 'Davi', sales: 2, stalled: 9 }),
    ]
    expect(sortByTeamHealth(input).map((r) => r.name)).toEqual(['Davi', 'Carla', 'Ana', 'Bruno'])
    // Não altera a lista original.
    expect(input[0]?.name).toBe('Bruno')
  })

  it('selo de risco: em dia, atenção e acima de 15', () => {
    expect(getRiskBadge(0)).toEqual({ label: 'Em dia', tone: 'ok' })
    expect(getRiskBadge(15)).toEqual({ label: '15 em Risco', tone: 'warning' })
    expect(getRiskBadge(16)).toEqual({ label: '16 em Risco', tone: 'error' })
  })
})

describe('distribuição por origem e região', () => {
  const leads = [
    lead({ id: '1', originId: 'meta-ads', region: 'Castelo', visitedAt: at(2), stageId: 'venda-concluida' }),
    lead({ id: '2', originId: 'meta-ads', region: 'Castelo' }),
    lead({ id: '3', originId: 'indicacao', region: null }),
    lead({ id: '4', originId: 'origem-apagada', region: 'Pampulha' }),
  ]

  it('origem: nome do catálogo (ou o id), participação, visitas, vendas e conversão', () => {
    const rows = buildOriginDistribution(leads, ORIGINS)

    expect(rows[0]).toEqual({
      key: 'meta-ads',
      label: 'Meta ADS',
      count: 2,
      share: 50,
      visits: 1,
      sales: 1,
      conversion: 50,
    })
    // Empate em quantidade: ordem alfabética do nome.
    expect(rows.slice(1).map((r) => r.label)).toEqual(['Indicação', 'origem-apagada'])
  })

  it('região: sem região vira "Não informada"', () => {
    const rows = buildRegionDistribution(leads)
    expect(rows.map((r) => [r.label, r.count])).toEqual([
      ['Castelo', 2],
      [NO_REGION_LABEL, 1],
      ['Pampulha', 1],
    ])
  })
})

describe('volume diário', () => {
  it('preenche com zero os dias sem lead, do início ao fim do período', () => {
    const points = buildDailyVolume(
      [lead({ createdAt: at(8, 9) }), lead({ createdAt: at(8, 23) }), lead({ createdAt: at(10) })],
      { from: '2026-12-07', to: TODAY },
      TODAY,
    )
    expect(points).toEqual([
      { date: '2026-12-07', count: 0 },
      { date: '2026-12-08', count: 2 },
      { date: '2026-12-09', count: 0 },
      { date: TODAY, count: 1 },
    ])
  })

  it('em "Tudo" começa no lead mais antigo e vai até hoje', () => {
    const points = buildDailyVolume([lead({ createdAt: at(7) })], null, TODAY)
    expect(points.map((p) => p.date)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', TODAY])
  })

  it('em "Tudo" sem leads mostra só hoje', () => {
    expect(buildDailyVolume([], null, TODAY)).toEqual([{ date: TODAY, count: 0 }])
  })

  it('eixo Y em múltiplos de 5 que cobrem o máximo', () => {
    expect(buildAxisTicks(0)).toEqual([4, 3, 2, 1, 0])
    expect(buildAxisTicks(10)).toEqual([20, 15, 10, 5, 0])
    expect(buildAxisTicks(47)).toEqual([60, 45, 30, 15, 0])
  })

  it('eixo X com no máximo 7 rótulos, incluindo o primeiro e o último', () => {
    expect(pickAxisLabels([1, 2, 3])).toEqual([1, 2, 3])
    const labels = pickAxisLabels(Array.from({ length: 30 }, (_, i) => i))
    expect(labels).toHaveLength(7)
    expect(labels[0]).toBe(0)
    expect(labels[6]).toBe(29)
  })
})

describe('leads parados por corretor', () => {
  it('agrupa os parados, com "Sem corretor atribuído" e id desconhecido', () => {
    const groups = groupStalledByBroker(
      [
        lead({ brokerId: 'arthur-amaral', createdAt: at(1) }),
        lead({ brokerId: 'arthur-amaral', createdAt: at(2) }),
        lead({ brokerId: 'arthur-amaral', createdAt: at(9) }),
        lead({ brokerId: null, createdAt: at(1) }),
        lead({ brokerId: 'ex-corretor', createdAt: at(1) }),
        lead({ brokerId: 'laura-muniz', createdAt: at(1), stageId: 'venda-concluida' }),
      ],
      BROKERS,
      NOW,
    )
    expect(groups).toEqual([
      { brokerId: 'arthur-amaral', name: 'Arthur Amaral', count: 2 },
      { brokerId: 'ex-corretor', name: 'ex-corretor', count: 1 },
      { brokerId: null, name: NO_BROKER_LABEL, count: 1 },
    ])
  })

  it('os mais antigos primeiro, no máximo 30', () => {
    const leads = Array.from({ length: 35 }, (_, i) =>
      lead({ id: `l${i}`, createdAt: new Date(NOW.getTime() - (6 + i) * DAY).toISOString() }),
    )
    const oldest = findOldestStalledLeads([...leads, lead({ id: 'recente', createdAt: at(9) })], NOW)
    expect(oldest).toHaveLength(30)
    expect(oldest[0]?.id).toBe('l34')
    expect(ids(oldest)).not.toContain('recente')
  })
})

describe('relatório por etapa e gargalo', () => {
  const leads = [
    lead({ id: '1', stageId: 'tentativa-contato', createdAt: at(1) }),
    lead({ id: '2', stageId: 'tentativa-contato', createdAt: at(9) }),
    lead({ id: '3', stageId: 'conversa-iniciada', createdAt: at(8) }),
    lead({ id: '4', stageId: 'venda-concluida', createdAt: at(1), closedAt: at(5) }),
    lead({ id: '5', stageId: 'lead-perdido', createdAt: at(1) }),
  ]

  it('uma linha por etapa (inclusive Lead Perdido), com média, avanço e parados', () => {
    const report = buildStageReport(leads, STAGES, NOW)
    const byId = (id: string) => report.find((r) => r.stage.id === id)

    expect(report).toHaveLength(15)
    // Média: (9 dias + 1 dia) / 2; avanço: 1 em Conversa Iniciada para 2 aqui.
    expect(byId('tentativa-contato')).toMatchObject({ count: 2, share: 40, averageMs: 5 * DAY, advance: 50, stalled: 1 })
    expect(byId('encaminhar')).toMatchObject({ count: 0, averageMs: null, advance: 0 })
    // Venda: média é o tempo até fechar; etapas finais não têm avanço.
    expect(byId('venda-concluida')).toMatchObject({ count: 1, averageMs: 4 * DAY, advance: null })
    expect(byId('lead-perdido')).toMatchObject({ count: 1, advance: null })
  })

  it('gargalo é a etapa ativa com mais leads; desempate pelo maior tempo médio', () => {
    const report = buildStageReport(leads, STAGES, NOW)
    expect(findBottleneck(report)?.stage.id).toBe('tentativa-contato')

    const tie = buildStageReport(
      [lead({ stageId: 'retorno', createdAt: at(9) }), lead({ stageId: 'follow-up', createdAt: at(2) })],
      STAGES,
      NOW,
    )
    expect(findBottleneck(tie)?.stage.id).toBe('follow-up')
  })

  it('sem leads ativos não há gargalo (vendas e perdas não contam)', () => {
    const report = buildStageReport(
      [lead({ stageId: 'venda-concluida' }), lead({ stageId: 'lead-perdido' })],
      STAGES,
      NOW,
    )
    expect(findBottleneck(report)).toBeNull()
  })
})

describe('insights', () => {
  const insightIds = (leads: LeadHistoryEntry[]) => buildInsights(leads, BROKERS, NOW).map((i) => i.id)

  it('sem leads ou só com leads encerrados não há alertas', () => {
    expect(buildInsights([], BROKERS, NOW)).toEqual([])
    expect(
      insightIds([
        lead({ stageId: 'venda-concluida', createdAt: at(1), brokerId: null }),
        lead({ stageId: 'lead-perdido', createdAt: at(1), brokerId: null }),
      ]),
    ).toEqual([])
  })

  it('mais de 7 dias sem interação: risco de perda', () => {
    const [insight] = buildInsights([lead({ temperature: 'frio', brokerId: null, createdAt: at(2, 9) })], BROKERS, NOW)
    expect(insight).toMatchObject({ id: 'sem-interacao', severity: 'alto' })
    expect(insight?.title).toBe('1 leads há mais de 7 dias sem interação — Risco de Perda')
  })

  it('visita agendada há mais de 4 dias sem resultado', () => {
    expect(
      insightIds([
        lead({
          stageId: 'visita-agendada',
          temperature: 'frio',
          brokerId: null,
          createdAt: at(1),
          scheduledAt: at(6, 9),
          lastContactAt: at(9),
        }),
      ]),
    ).toEqual(['visita-sem-retorno'])
    // 3 dias: ainda não.
    expect(
      insightIds([
        lead({ stageId: 'visita-agendada', temperature: 'frio', brokerId: null, scheduledAt: at(7), lastContactAt: at(9) }),
      ]),
    ).toEqual([])
  })

  it('lead quente sem contato há mais de 3 dias', () => {
    expect(insightIds([lead({ temperature: 'quente', brokerId: null, createdAt: at(6, 9) })])).toEqual([
      'quentes-sem-contato',
    ])
    expect(insightIds([lead({ temperature: 'morno', brokerId: null, createdAt: at(6, 9) })])).toEqual([])
  })

  it('corretor sem atividade há mais de 4 dias: conta corretores e mostra os nomes', () => {
    const insights = buildInsights(
      [
        lead({ id: 'a', temperature: 'frio', brokerId: 'arthur-amaral', createdAt: at(1), lastContactAt: at(5, 9) }),
        lead({ id: 'l', temperature: 'frio', brokerId: 'laura-muniz', createdAt: at(1), lastContactAt: at(9) }),
      ],
      BROKERS,
      NOW,
    )
    expect(insights).toHaveLength(1)
    expect(insights[0]).toMatchObject({ id: 'corretores-inativos', severity: 'atencao' })
    expect(insights[0]?.title).toBe('1 corretor(es) sem registrar atividade recente (Arthur Amaral)')
    expect(ids(insights[0]?.leads ?? [])).toEqual(['a'])
  })

  it('basta um lead recente para o corretor não estar inativo', () => {
    expect(
      insightIds([
        lead({ temperature: 'frio', brokerId: 'arthur-amaral', lastContactAt: at(5, 9) }),
        lead({ temperature: 'frio', brokerId: 'arthur-amaral', lastContactAt: at(9) }),
      ]),
    ).toEqual([])
  })

  it('proposta ou negociação parada há mais de 6 dias', () => {
    for (const stageId of ['proposta-apresentada', 'negociacao-pasta', 'reserva']) {
      expect(insightIds([lead({ stageId, temperature: 'frio', brokerId: null, lastContactAt: at(3, 11) })])).toEqual([
        'negociacoes-paradas',
      ])
    }
  })

  it('um lead pode cair em mais de um alerta', () => {
    expect(insightIds([lead({ temperature: 'quente', brokerId: 'arthur-amaral', createdAt: at(1) })])).toEqual([
      'sem-interacao',
      'quentes-sem-contato',
      'corretores-inativos',
    ])
  })
})

describe('tabelas das listas', () => {
  const lookups = buildLookups({ stages: STAGES, brokers: BROKERS, origins: ORIGINS })

  it('lista de leads: mais parado primeiro, nomes do catálogo e sem corretor', () => {
    const rows = toLeadRows(
      [
        lead({ id: 'novo', name: 'Novo', createdAt: at(9), brokerId: 'arthur-amaral' }),
        lead({ id: 'velho', name: 'Velho', createdAt: at(1), brokerId: null, stageId: 'etapa-x' }),
      ],
      lookups,
      NOW,
    )
    expect(rows).toEqual([
      { id: 'velho', cells: ['Velho', '(31) 99999-0000', 'etapa-x', NO_BROKER_LABEL, '9 dias'] },
      { id: 'novo', cells: ['Novo', '(31) 99999-0000', 'Tentativa de Contato', 'Arthur Amaral', '1 dias'] },
    ])
  })

  it('lista da fila: por vencimento, com tarefa sem lead e campos vazios', () => {
    const rows = toQueueRows(
      [
        queueItem({ id: '2', dueDate: '2026-12-08' }),
        queueItem({ id: '1', dueDate: '2026-12-01', leadName: null, phone: null, stageId: null, brokerId: null }),
      ],
      lookups,
    )
    expect(rows).toEqual([
      { id: '1', cells: ['Tarefa sem lead', '—', '—', NO_BROKER_LABEL, '01/12/2026'] },
      { id: '2', cells: ['Maria Souza', '(31) 99999-0000', 'Retorno', 'Arthur Amaral', '08/12/2026'] },
    ])
  })

  it('detalhe do lead com datas formatadas e campos vazios', () => {
    const rows = toLeadDetailRows(
      lead({ createdAt: at(1, 9, 30), lastContactAt: at(9, 14, 5), region: null, originId: 'meta-ads' }),
      lookups,
      NOW,
    )
    const field = (label: string) => rows.find((r) => r.id === label)?.cells[1]
    expect(field('Origem')).toBe('Meta ADS')
    expect(field('Região / Bairro')).toBe(NO_REGION_LABEL)
    expect(field('Captado em')).toBe('01/12/2026 09:30')
    expect(field('Primeiro contato')).toBe('—')
    expect(field('Último contato')).toBe('09/12/2026 14:05')
    expect(field('Dias parado')).toBe('0 dias')
  })
})

describe('exportação CSV', () => {
  const kpis: ReportKpis = {
    leads: 10,
    active: 6,
    sales: 2,
    lost: 2,
    visitsScheduled: 4,
    visitsDone: 3,
    noShows: 1,
    stalled: 3,
    overdueFollowUps: 5,
    averageDaysToSale: null,
  }
  const ranking = [row({ name: 'Arthur', leads: 4, sales: 1, conversion: 25, firstContactMs: 2 * HOUR })]

  it('funil: primeira etapa sem conversão', () => {
    const lines = buildFunnelCsvLines(buildFunnel([lead({ stageId: 'encaminhar' })], STAGES))
    expect(lines[0]).toEqual(['Etapa', 'Leads', '% do Total', 'Conversão'])
    expect(lines[1]).toEqual(['Encaminhar', 1, '100%', '—'])
  })

  it('ranking com posição e tempo do 1º contato', () => {
    expect(buildRankingCsvLines(ranking)[1]).toEqual(['1º', 'Arthur', 4, 0, 0, 1, '25%', '2h 0m'])
  })

  it('distribuição e parados', () => {
    const lines = buildDistributionCsvLines('Origem', buildOriginDistribution([lead()], ORIGINS))
    expect(lines[1]).toEqual(['Meta ADS', 1, '100%', 0, 0, '0%'])
    expect(buildStalledCsvLines([{ brokerId: null, name: NO_BROKER_LABEL, count: 2 }], 4, 1)).toEqual([
      ['Corretor', 'Leads Parados (>5 dias)'],
      [NO_BROKER_LABEL, 2],
      [],
      ['Follow-ups / Tarefas Vencidas', 4],
      ['Leads Redistribuídos', 1],
    ])
  })

  it('relatório clássico completo, separado por ponto e vírgula', () => {
    const csv = buildClassicCsv({
      periodLabel: 'Últimos 7 dias',
      kpis,
      funnel: [],
      ranking,
      origins: [],
      regions: [],
    })
    const lines = csv.split('\r\n')
    expect(lines[0]).toBe('"Relatórios Comerciais Clássicos";"Últimos 7 dias"')
    expect(lines).toContain('"Leads no Período";"10"')
    expect(lines).toContain('"Follow-ups Vencidos";"5"')
    expect(csv).toContain('"1º";"Arthur"')
  })

  it('relatório gerencial completo com taxas e "—" sem vendas', () => {
    const csv = buildManagerCsv({
      periodLabel: 'Mês atual',
      kpis,
      stages: buildStageReport([], STAGES.slice(0, 1), NOW),
      team: ranking,
      oldest: [lead({ name: 'Cliente Parado', createdAt: at(1) })],
      lookups: buildLookups({ stages: STAGES, brokers: BROKERS, origins: ORIGINS }),
      now: NOW,
    })
    const lines = csv.split('\r\n')
    expect(lines).toContain('"Conversão Geral";"20%"')
    expect(lines).toContain('"Taxa de Perda";"20%"')
    expect(lines).toContain('"No-Show de Visitas";"25%"')
    expect(lines).toContain('"Tempo Médio até Venda (dias)";"—"')
    expect(lines).toContain('"Encaminhar";"0";"0%";"< 1 hora";"0%";"0"')
    expect(csv).toContain('"Cliente Parado"')
  })

  it('aspas no conteúdo são escapadas', () => {
    const csv = buildClassicCsv({ periodLabel: 'Hoje "teste"', kpis, funnel: [], ranking: [], origins: [], regions: [] })
    expect(csv.split('\r\n')[0]).toBe('"Relatórios Comerciais Clássicos";"Hoje ""teste"""')
  })
})
