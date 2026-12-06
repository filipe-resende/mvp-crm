import { useState, type FormEvent, type ReactNode } from 'react'
import type { DateRange } from '../../types/date-range'

interface PeriodFilterProps {
  idPrefix: string
  label: string
  period: DateRange
  onApply: (period: DateRange) => void
  children?: ReactNode
}

const dateInputClass =
  'px-2.5 py-1 rounded-md bg-light-surface-container-lowest/90 border border-light-outline-variant/60 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary'
const labelClass =
  'font-body text-label-sm uppercase tracking-wider text-light-on-surface-variant'

function PeriodFilter({ idPrefix, label, period, onApply, children }: PeriodFilterProps) {
  const [draft, setDraft] = useState<DateRange>(period)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draft.from && draft.to && draft.from <= draft.to) {
      onApply({ ...draft })
    }
  }

  return (
    <section
      aria-label={label}
      className="p-3.5 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-wrap items-center justify-between gap-3"
    >
      <form className="flex flex-wrap items-center gap-2" onSubmit={handleSubmit}>
        <label htmlFor={`${idPrefix}-data-de`} className={labelClass}>
          De
        </label>
        <input
          id={`${idPrefix}-data-de`}
          type="date"
          required
          value={draft.from}
          max={draft.to || undefined}
          onChange={(event) => setDraft({ ...draft, from: event.target.value })}
          className={dateInputClass}
        />
        <label htmlFor={`${idPrefix}-data-ate`} className={`${labelClass} ml-1`}>
          Até
        </label>
        <input
          id={`${idPrefix}-data-ate`}
          type="date"
          required
          value={draft.to}
          min={draft.from || undefined}
          onChange={(event) => setDraft({ ...draft, to: event.target.value })}
          className={dateInputClass}
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-md shadow-sm hover:opacity-90 transition-opacity"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            filter_alt
          </span>
          <span>Aplicar</span>
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2.5">{children}</div>
    </section>
  )
}

export default PeriodFilter
