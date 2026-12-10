import { describe, expect, it } from 'vitest'
import { shift } from '@/test/factories'
import { addDays, addMonths, formatShiftRange, formatWeekLabel, monthRange, shiftTime, weekDays } from './agenda'

describe('datas da agenda', () => {
  it('soma dias atravessando o mês e o ano', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30')
  })

  it('a semana vai de domingo a sábado', () => {
    const days = weekDays('2026-12-10')
    expect(days[0]).toBe('2026-12-06')
    expect(days[6]).toBe('2026-12-12')
  })

  it('o intervalo do mês vai do dia 1 ao último dia', () => {
    expect(monthRange('2026-02-15')).toEqual(['2026-02-01', '2026-02-28'])
    expect(addMonths('2026-12-20', 1)).toBe('2027-01-01')
  })

  it('a semana que cruza meses mostra os dois', () => {
    expect(formatWeekLabel('2026-12-01')).toBe('Novembro – Dezembro de 2026')
  })
})

describe('turnos de escala', () => {
  it('mostra a hora sem os segundos', () => {
    expect(shiftTime('08:30:00')).toBe('08:30')
  })

  it('faixa curta em horas cheias e com minutos quando precisa', () => {
    expect(formatShiftRange(shift())).toBe('08h–17h')
    expect(formatShiftRange(shift({ startsAt: '08:30:00', endsAt: '12:00:00' }))).toBe('08:30–12h')
  })
})
