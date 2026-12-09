import { Fragment } from 'react'
import type { Appointment } from '@/types/agenda'
import {
  AGENDA_HOURS,
  appointmentDate,
  appointmentHour,
  appointmentTime,
  dayOfMonth,
  formatHour,
  weekdayLabel,
} from '@/utils/agenda'
import { KIND_CARD_CLASS, STATUS_ICON, surfacePanelClass } from './agenda-styles'

interface WeeklyGridProps {
  days: string[]
  today: string
  appointments: Appointment[]
  standNames: Map<string, string>
  brokerShortNames: Map<string, string>
  onSelect: (appointment: Appointment) => void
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
          <span className="font-mono text-label-sm uppercase tracking-wider text-light-on-surface-variant">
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
                className={`font-body text-label-sm uppercase tracking-wider ${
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
