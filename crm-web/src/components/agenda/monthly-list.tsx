import type { Appointment } from '@/types/agenda'
import { formatAppointmentSlot, formatMonthYear, STATUS_LABEL } from '@/utils/agenda'
import { badgeClass, KIND_DOT_CLASS, STATUS_BADGE_CLASS, surfacePanelClass } from './agenda-styles'

interface MonthlyListProps {
  monthDate: string
  appointments: Appointment[]
  standNames: Map<string, string>
  brokerNames: Map<string, string>
  /** Visão do corretor: sem o "Corretor: ..." em cada compromisso. */
  hideBroker?: boolean
  onSelect: (appointment: Appointment) => void
}

function MonthlyList({ monthDate, appointments, standNames, brokerNames, onSelect, hideBroker = false }: MonthlyListProps) {
  const activeCount = appointments.filter((item) => item.status !== 'cancelada').length

  return (
    <section aria-label="Lista mensal de agendamentos" className={`${surfacePanelClass} p-5 flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-3 pb-2 border-b border-light-outline-variant/40">
        <h2 className="font-headline text-title-lg text-light-on-surface">
          Visitas Agendadas — {formatMonthYear(monthDate)}
        </h2>
        <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
          {activeCount} agendamento{activeCount === 1 ? '' : 's'}
        </span>
      </div>

      {appointments.length === 0 ? (
        <p className="py-8 text-center font-body text-body-md text-light-on-surface-variant">
          Nenhum agendamento neste mês com os filtros atuais.
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {appointments.map((item) => {
            const isCancelled = item.status === 'cancelada'
            return (
              <li
                key={item.id}
                className={`p-3.5 rounded-md bg-light-surface-container-low border border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-3 ${
                  isCancelled ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2.5 py-1 rounded-md bg-light-primary text-light-on-primary font-mono text-mono-sm tabular-nums shrink-0">
                    {formatAppointmentSlot(item)}
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${KIND_DOT_CLASS[item.kind]}`}
                        aria-hidden="true"
                      />
                      <span
                        className={`font-body text-title-md text-light-on-surface truncate ${
                          isCancelled ? 'line-through' : ''
                        }`}
                      >
                        {item.leadName}
                      </span>
                      <span className={`${badgeClass} ${STATUS_BADGE_CLASS[item.status]}`}>
                        {STATUS_LABEL[item.status]}
                      </span>
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {standNames.get(item.standId) ?? item.standId} ·{' '}
                      {!hideBroker && (
                        <>Corretor: {(item.brokerId && brokerNames.get(item.brokerId)) || 'Sem corretor'} · </>
                      )}
                      {item.leadPhone}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className="px-3 py-1.5 rounded-md bg-light-surface-variant text-light-primary font-body text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors"
                >
                  Ver detalhes
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default MonthlyList
