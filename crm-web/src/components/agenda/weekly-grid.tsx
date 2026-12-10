import { Fragment } from 'react'
import type { Appointment, ScheduleShift } from '@/types/agenda'
import {
  AGENDA_HOURS,
  appointmentDate,
  appointmentHour,
  appointmentTime,
  dayOfMonth,
  formatHour,
  formatShiftRange,
  SHIFT_KIND_LABEL,
  weekdayLabel,
} from '@/utils/agenda'
import { KIND_CARD_CLASS, SHIFT_BAR_CLASS, SHIFT_ICON, STATUS_ICON, surfacePanelClass } from './agenda-styles'

interface WeeklyGridProps {
  days: string[]
  today: string
  appointments: Appointment[]
  standNames: Map<string, string>
  brokerShortNames: Map<string, string>
  onSelect: (appointment: Appointment) => void
  /** Turnos de escala da semana: aparecem numa faixa logo abaixo dos dias. */
  shifts?: ScheduleShift[]
  onSelectShift?: (shift: ScheduleShift) => void
  /** Visão do corretor: a agenda é só dele, então o nome do corretor não aparece no compromisso. */
  hideBroker?: boolean
}

function WeeklyGrid({
  days,
  today,
  appointments,
  standNames,
  brokerShortNames,
  onSelect,
  shifts = [],
  onSelectShift,
  hideBroker = false,
}: WeeklyGridProps) {
  // Índice "data|hora" → compromissos daquele horário (um horário pode ter vários corretores).
  const bySlot = new Map<string, Appointment[]>()
  for (const appointment of appointments) {
    const key = `${appointmentDate(appointment)}|${appointmentHour(appointment)}`
    bySlot.set(key, [...(bySlot.get(key) ?? []), appointment])
  }

  return (
    <section aria-label="Grade horária semanal" className={`${surfacePanelClass} overflow-x-auto`}>
      <div className="min-w-[920px] grid grid-cols-8">
        <div className="px-3 py-3.5 bg-light-surface-container-low border-b border-r border-light-outline-variant/40 flex items-center justify-center">
          <span className="font-mono text-label-smr text-light-on-surface-variant">
            HORA
          </span>
        </div>
        {days.map((day, index) => {
          const isToday = day === today
          return (
            <div
              key={day}
              className={`px-3 py-3 border-b ${index < 6 ? 'border-r' : ''} border-light-outline-variant/40 flex flex-col items-center justify-center gap-0.5 ${
                isToday ? 'bg-light-surface-variant/75' : 'bg-light-surface-container-low'
              }`}
            >
              <span
                className={`font-body text-label-md font-semibold ${
                  isToday ? 'text-light-primary' : 'text-light-on-surface-variant'
                }`}
              >
                {weekdayLabel(day)}
              </span>
              <span
                className={`font-headline text-title-md tabular-nums ${
                  isToday ? 'text-light-primary' : 'text-light-on-surface'
                }`}
              >
                {dayOfMonth(day)}
              </span>
            </div>
          )
        })}

        {shifts.length > 0 && (
          <>
            <div className="px-3 py-2 bg-light-surface-container-low border-b border-r border-light-outline-variant/40 flex items-center justify-center gap-1 text-light-on-surface-variant">
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                event_upcoming
              </span>
              <span className="font-body text-label-md font-semibold">Escala</span>
            </div>
            {days.map((day, index) => (
              <ul
                key={day}
                aria-label={`Escala de ${weekdayLabel(day)} ${dayOfMonth(day)}`}
                className={`p-1.5 flex flex-col gap-1 border-b ${index < 6 ? 'border-r' : ''} border-light-outline-variant/40 ${
                  day === today ? 'bg-light-surface-variant/25' : 'bg-light-surface-container-lowest'
                }`}
              >
                {shifts
                  .filter((shift) => shift.date === day)
                  .map((shift) => {
                    const label = hideBroker
                      ? SHIFT_KIND_LABEL[shift.kind]
                      : (brokerShortNames.get(shift.brokerId) ?? shift.brokerId)
                    return (
                      <li key={shift.id}>
                        <button
                          type="button"
                          onClick={() => onSelectShift?.(shift)}
                          title={`${SHIFT_KIND_LABEL[shift.kind]} · ${formatShiftRange(shift)}${shift.description ? ` · ${shift.description}` : ''}`}
                          className={`w-full text-left pl-1.5 pr-2 py-1 rounded-r-md border-l-[3px] ${SHIFT_BAR_CLASS[shift.kind]} flex items-center gap-1.5 hover:brightness-95 focus-visible:outline-2 focus-visible:outline-light-primary`}
                        >
                          <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                            {SHIFT_ICON[shift.kind]}
                          </span>
                          <span className="font-body text-label-sm font-semibold tabular-nums shrink-0">
                            {formatShiftRange(shift)}
                          </span>
                          <span className="font-body text-label-sm truncate">{label}</span>
                        </button>
                      </li>
                    )
                  })}
              </ul>
            ))}
          </>
        )}

        {AGENDA_HOURS.map((hour) => (
          <Fragment key={hour}>
            <div className="px-3 py-4 bg-light-surface-container-low/70 border-b border-r border-light-outline-variant/30 flex items-center justify-center">
              <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                {formatHour(hour)}
              </span>
            </div>
            {days.map((day, index) => {
              const items = bySlot.get(`${day}|${hour}`) ?? []
              return (
                <div
                  key={day}
                  className={`p-1.5 min-h-[60px] flex flex-col gap-1 ${
                    day === today ? 'bg-light-surface-variant/25' : 'bg-light-surface-container-lowest/40'
                  } border-b ${index < 6 ? 'border-r' : ''} border-light-outline-variant/25 hover:bg-light-surface-container-low/60 transition-colors`}
                >
                  {items.map((item) => {
                    const time = appointmentTime(item)
                    const statusIcon = STATUS_ICON[item.status]
                    const brokerName = item.brokerId ? brokerShortNames.get(item.brokerId) : null
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelect(item)}
                        title={item.title}
                        className={`w-full text-left p-2 rounded-md border ${KIND_CARD_CLASS[item.kind]} ${
                          item.status === 'realizada' || item.status === 'nao-compareceu' ? 'opacity-70' : ''
                        } flex flex-col gap-0.5 shadow-sm hover:shadow-md transition-shadow`}
                      >
                        <span className="flex items-center justify-between gap-1">
                          <span className="font-body text-label-md font-semibold truncate">{item.leadName}</span>
                          {statusIcon && (
                            <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                              {statusIcon}
                            </span>
                          )}
                        </span>
                        <span className="font-body text-label-sm truncate">
                          {standNames.get(item.standId) ?? item.standId}
                        </span>
                        {hideBroker ? (
                          !time.endsWith(':00') && (
                            <span className="font-mono text-label-sm opacity-80 truncate">{time}</span>
                          )
                        ) : (
                          <span className="font-mono text-label-sm opacity-80 truncate">
                            {time.endsWith(':00') ? '' : `${time} · `}
                            {brokerName ?? 'Sem corretor'}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </Fragment>
        ))}
      </div>
    </section>
  )
}

export default WeeklyGrid
