import type { DateRange } from '@/types/date-range'
import { DASHBOARD_YEARS, MONTH_NAMES, monthRange } from './month-period'

const pillBase = 'px-2.5 py-1 rounded-sm text-label-md'
const pillActive = 'bg-light-primary text-light-on-primary shadow-sm'
const pillIdle = 'text-light-on-surface-variant hover:bg-light-surface-container-low'

interface MonthYearFilterProps {
  period: DateRange
  onApply: (period: DateRange) => void
}

/** Filtro por mês e ano do dashboard do corretor (modelo `corretores/dashboard`), no lugar do "De / Até". */
function MonthYearFilter({ period, onApply }: MonthYearFilterProps) {
  const [year, month] = period.from.split('-').map(Number)
  const monthIndex = month - 1

  return (
    <section
      aria-label="Filtro de mês e ano"
      className="p-3.5 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-wrap items-center justify-between gap-4"
    >
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-body text-label-sm uppercase tracking-wider text-light-on-surface-variant mr-1">Mês</span>
          {MONTH_NAMES.map((name, index) => (
            <button
              key={name}
              type="button"
              aria-pressed={index === monthIndex}
              onClick={() => onApply(monthRange(year, index))}
              className={`${pillBase} font-body ${index === monthIndex ? pillActive : pillIdle}`}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="h-5 w-px bg-light-outline-variant/50 hidden sm:block" />
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-body text-label-sm uppercase tracking-wider text-light-on-surface-variant mr-1">Ano</span>
          {DASHBOARD_YEARS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === year}
              onClick={() => onApply(monthRange(option, monthIndex))}
              className={`${pillBase} font-mono ${option === year ? pillActive : pillIdle}`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

export default MonthYearFilter
