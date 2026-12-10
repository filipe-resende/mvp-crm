import { describe, expect, it } from 'vitest'
import { queueItem } from '@/test/factories'
import type { Interaction, Sale } from '@/types/performance'
import { buildQueue, isInScope, summarizePerformance, toSaoPauloDate } from './performance-metrics'

/** Performance do Dia: fila única do dia e números de hoje. */
const TODAY = '2026-12-10'
const STAGE_NAMES = { retorno: 'Retorno', 'visita-agendada': 'Visita Agendada' }

const at = (day: number, hour = 10) => `2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00-03:00`

function interaction(overrides: Partial<Interaction> = {}): Interaction {
  return { id: 'i1', queueItemId: 'fila-1', brokerId: 'arthur-amaral', kind: 'lead', createdAt: at(10), ...overrides }
}

function sale(overrides: Partial<Sale> = {}): Sale {
  return { id: 's1', brokerId: 'arthur-amaral', leadName: 'Maria', value: 500_000, closedAt: at(10), ...overrides }
}

describe('data e escopo', () => {
  it('a data é a de Brasília, não a UTC', () => {
    expect(toSaoPauloDate('2026-12-11T01:00:00Z')).toBe('2026-12-10')
    expect(toSaoPauloDate(new Date('2026-12-11T03:00:00Z'))).toBe('2026-12-11')
  })

  it('Minha Performance (gestor) = itens sem corretor; equipe = todos; corretor = os dele', () => {
    expect(isInScope(null, { kind: 'me' })).toBe(true)
    expect(isInScope('arthur-amaral', { kind: 'me' })).toBe(false)
    expect(isInScope('arthur-amaral', { kind: 'team' })).toBe(true)
    expect(isInScope(null, { kind: 'team' })).toBe(true)
    expect(isInScope('arthur-amaral', { kind: 'broker', brokerId: 'arthur-amaral' })).toBe(true)
    expect(isInScope('laura-muniz', { kind: 'broker', brokerId: 'arthur-amaral' })).toBe(false)
  })
})

describe('fila do dia', () => {
  it('tarefas: vencidas e de hoje entram; futuras e concluídas em outro dia não', () => {
    const queue = buildQueue(
      [
        queueItem({ id: 'atrasada', dueDate: '2026-12-07' }),
        queueItem({ id: 'hoje', dueDate: TODAY }),
        queueItem({ id: 'amanha', dueDate: '2026-12-11' }),
        queueItem({ id: 'sem-data', dueDate: null }),
        queueItem({ id: 'feita-ontem', dueDate: '2026-12-08', completedAt: at(9) }),
        queueItem({ id: 'feita-hoje', dueDate: '2026-12-08', completedAt: at(10) }),
      ],
      TODAY,
      STAGE_NAMES,
    )

    expect(queue.map((entry) => entry.item.id)).toEqual(['atrasada', 'hoje', 'feita-hoje'])
    expect(queue[0]).toMatchObject({
      category: 'vencida',
      delay: 3,
      badge: '3d de atraso',
      badgeTone: 'overdue',
      title: 'Lead: Maria Souza',
      description: 'Vencida em 07/12/2026',
    })
    expect(queue[1]).toMatchObject({ delay: 0, badge: 'vence hoje', description: 'Vence hoje' })
    expect(queue[2]).toMatchObject({ isDone: true, badgeTone: 'done' })
  })

  it('leads e visitas: dias sem contato, e contato de hoje conta como feito', () => {
    const queue = buildQueue(
      [
        queueItem({ id: 'lead-1d', kind: 'lead', stageId: 'retorno', lastContactAt: at(9) }),
        queueItem({ id: 'visita-4d', kind: 'visita', stageId: 'visita-agendada', lastContactAt: at(6) }),
        queueItem({ id: 'lead-hoje', kind: 'lead', lastContactAt: at(10, 8) }),
        queueItem({ id: 'lead-sem-contato', kind: 'lead', lastContactAt: null, stageId: null, phone: null }),
      ],
      TODAY,
      STAGE_NAMES,
    )
    const byId = Object.fromEntries(queue.map((entry) => [entry.item.id, entry]))

    expect(byId['lead-1d']).toMatchObject({
      category: 'novo',
      delay: 1,
      badge: '1d sem contato',
      badgeTone: 'stale',
      title: 'Etapa: Retorno • Tel: (31) 99999-0000',
      description: 'Sem contato há 1 dia. Agende ou ligue para reaquecer o lead.',
    })
    expect(byId['visita-4d']).toMatchObject({ category: 'visita', badgeTone: 'visit', badge: '4d sem contato' })
    expect(byId['visita-4d']?.description).toContain('há 4 dias')
    expect(byId['lead-hoje']).toMatchObject({ isDone: true, badge: 'contato hoje', badgeTone: 'done' })
    // Sem contato registrado: conta como de hoje.
    expect(byId['lead-sem-contato']).toMatchObject({ isDone: true, title: 'Etapa: — • Tel: —' })
  })

  it('ordem: pendentes antes dos feitos; tarefas, visitas, leads; mais atrasado primeiro', () => {
    const queue = buildQueue(
      [
        queueItem({ id: 'lead-feito', kind: 'lead', lastContactAt: at(10) }),
        queueItem({ id: 'lead-2d', kind: 'lead', lastContactAt: at(8) }),
        queueItem({ id: 'lead-5d', kind: 'lead', lastContactAt: at(5) }),
        queueItem({ id: 'visita-1d', kind: 'visita', lastContactAt: at(9) }),
        queueItem({ id: 'tarefa-hoje', dueDate: TODAY }),
      ],
      TODAY,
      STAGE_NAMES,
    )
    expect(queue.map((entry) => entry.item.id)).toEqual(['tarefa-hoje', 'visita-1d', 'lead-5d', 'lead-2d', 'lead-feito'])
  })
})

describe('números do dia', () => {
  const items = [
    queueItem({ id: 'feita', dueDate: '2026-12-09', completedAt: at(10) }),
    queueItem({ id: 'feita-ontem', dueDate: '2026-12-08', completedAt: at(9) }),
    queueItem({ id: 'pendente', dueDate: '2026-12-09' }),
    queueItem({ id: 'pendente-hoje', dueDate: TODAY }),
    queueItem({ id: 'futura', dueDate: '2026-12-12' }),
    queueItem({ id: 'lead', kind: 'lead' }),
  ]
  const interactions = [
    interaction({ id: '1', queueItemId: 'a', kind: 'lead' }),
    interaction({ id: '2', queueItemId: 'a', kind: 'visita' }),
    interaction({ id: '3', queueItemId: 'b', kind: 'visita', brokerId: 'laura-muniz' }),
    interaction({ id: '4', queueItemId: 'c', brokerId: null }),
    interaction({ id: '5', queueItemId: 'd', createdAt: at(9) }),
  ]
  const sales = [
    sale({ value: 500_000 }),
    sale({ id: 's2', value: 300_000, brokerId: 'laura-muniz' }),
    sale({ id: 's3', value: 900_000, closedAt: at(9) }),
  ]

  it('equipe: tudo de hoje', () => {
    expect(summarizePerformance(items, interactions, sales, TODAY, { kind: 'team' })).toEqual({
      leadsWorked: 3,
      interactions: 4,
      visits: 2,
      tasksDone: 1,
      tasksPending: 2,
      salesValue: 800_000,
    })
  })

  it('um corretor: só as interações e vendas dele', () => {
    expect(
      summarizePerformance(items, interactions, sales, TODAY, { kind: 'broker', brokerId: 'arthur-amaral' }),
    ).toMatchObject({ leadsWorked: 1, interactions: 2, visits: 1, salesValue: 500_000 })
  })

  it('Minha Performance do gestor: só o que não tem corretor', () => {
    expect(summarizePerformance(items, interactions, sales, TODAY, { kind: 'me' })).toMatchObject({
      leadsWorked: 1,
      interactions: 1,
      visits: 0,
      salesValue: 0,
    })
  })

  it('sem dados: tudo zero', () => {
    expect(summarizePerformance([], [], [], TODAY, { kind: 'team' })).toEqual({
      leadsWorked: 0,
      interactions: 0,
      visits: 0,
      tasksDone: 0,
      tasksPending: 0,
      salesValue: 0,
    })
  })
})
