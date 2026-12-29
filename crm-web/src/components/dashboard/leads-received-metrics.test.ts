import { describe, expect, it } from 'vitest'
import type { LeadsReceived } from '@/types/leads-received'
import { availableYears, buildBuckets, buildSheetRows, countLeads, rangeOf, shiftDate } from './leads-received-metrics'

const DATA: LeadsReceived = {
  sheets: [
    { id: 's1', title: 'Regional', teamName: 'Pipeline do regional', connected: true },
    { id: 's2', title: 'Equipe', teamName: 'Laura', connected: true },
    { id: 's3', title: null, teamName: null, connected: false },
  ],
  days: [
    { date: '2025-12-31', sheetId: 's3', count: 7 },
    { date: '2026-11-30', sheetId: 's1', count: 2 },
    { date: '2026-12-01', sheetId: 's1', count: 3 },
    { date: '2026-12-31', sheetId: null, count: 1 },
  ],
}

describe('leads recebidos', () => {
  it('dia, mês e ano, inclusive na virada do ano e em fevereiro', () => {
    expect(rangeOf('day', '2026-12-31')).toEqual({ from: '2026-12-31', to: '2026-12-31' })
    expect(rangeOf('month', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(rangeOf('year', '2026-12-31')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(shiftDate('day', '2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDate('month', '2026-01-31', -1)).toBe('2025-12-01')
    expect(shiftDate('month', '2026-01-31', 1)).toBe('2026-02-01')
    expect(shiftDate('year', '2026-12-31', -1).slice(0, 4)).toBe('2025')
  })

  it('soma por planilha e bate com o total geral', () => {
    const range = rangeOf('month', '2026-12-10')
    const rows = buildSheetRows(DATA, range)
    expect(rows.map((row) => [row.title, row.count, row.percent])).toEqual([
      ['Regional', 3, 75],
      ['Sem planilha', 1, 25],
      ['Equipe', 0, 0],
    ])
    expect(countLeads(DATA, range)).toBe(4)
    expect(buildSheetRows(DATA, rangeOf('year', '2025-01-01'))[0]?.title).toBe('Planilha desconectada')
  })

  it('evolução por dia no mês, por mês no ano e no período longo', () => {
    const month = buildBuckets(DATA, 'month', rangeOf('month', '2026-12-10'))
    expect(month).toHaveLength(31)
    expect(month[0]?.count).toBe(3)

    const year = buildBuckets(DATA, 'year', rangeOf('year', '2026-12-10'))
    expect(year.map((bucket) => bucket.count)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 4])

    const custom = buildBuckets(DATA, 'custom', { from: '2026-09-15', to: '2026-12-15' })
    expect(custom.map((bucket) => bucket.range)).toEqual([
      { from: '2026-09-15', to: '2026-09-30' },
      { from: '2026-10-01', to: '2026-10-31' },
      { from: '2026-11-01', to: '2026-11-30' },
      { from: '2026-12-01', to: '2026-12-15' },
    ])
    expect(buildBuckets(DATA, 'day', rangeOf('day', '2026-12-01'))).toEqual([])
  })

  it('anos do primeiro lead até o atual', () => {
    expect(availableYears(DATA, '2027-01-02')).toEqual([2027, 2026, 2025])
  })
})
