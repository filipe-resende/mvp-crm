import type { ReactNode } from 'react'
import type { FunnelRow } from './dashboard-metrics'
import { DEFAULT_ROW_STYLE } from './dashboard-styles'

interface BarChartCardProps {
  title: string
  subtitle?: string
  periodLabel: string
  headerIcon?: string
  rows: FunnelRow[]
  rowStyles: Record<string, { bar: string; label?: string; value?: string }>
  formatPercent: (value: number) => string
  emptyMessage: string
  highlightTopRows?: number
}

function BarChartCard({
  title,
  subtitle,
  periodLabel,
  headerIcon,
  rows,
  rowStyles,
  formatPercent,
  emptyMessage,
  highlightTopRows = 0,
}: BarChartCardProps) {
  let headerExtra: ReactNode = null
  if (headerIcon) {
    headerExtra = (
      <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
        {headerIcon}
      </span>
    )
  }

  return (
    <section className="w-full p-5 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-col gap-4">
      <header
        className={`flex flex-wrap justify-between gap-2 pb-3 border-b border-light-outline-variant/30 ${subtitle ? 'items-start' : 'items-center'}`}
      >
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-title-lg text-light-on-surface">{title}</h2>
          {subtitle && (
            <p className="font-body text-body-sm text-light-on-surface-variant">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-light-surface-container text-light-on-surface-variant font-body text-label-md">
            {periodLabel}
          </span>
          {headerExtra}
        </div>
      </header>

      {rows.length === 0 ? (
        <p className="py-6 text-center font-body text-body-sm text-light-on-surface-variant">
          {emptyMessage}
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {rows.map((row, index) => {
            const style = rowStyles[row.id] ?? DEFAULT_ROW_STYLE
            const isHighlighted = index < highlightTopRows && row.count > 0
            const valueClass =
              style.value ??
              (isHighlighted ? 'font-semibold text-light-primary' : 'text-light-on-surface')

            return (
              <li
                key={row.id}
                className="grid grid-cols-12 items-center gap-3"
                title={`${row.label}: ${row.count.toLocaleString('pt-BR')}`}
              >
                <span
                  className={`col-span-5 sm:col-span-4 font-body text-body-md ${style.label ?? 'text-light-on-surface'}`}
                >
                  {row.label}
                </span>
                <div
                  role="progressbar"
                  aria-label={row.label}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(row.width)}
                  className="col-span-5 sm:col-span-7 h-2.5 rounded-full bg-light-surface-container overflow-hidden"
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ease-out ${style.bar}`}
                    style={{ width: `${row.width}%` }}
                  />
                </div>
                <span
                  className={`col-span-2 sm:col-span-1 text-right font-mono text-mono-sm tabular-nums ${valueClass}`}
                >
                  {formatPercent(row.percent)}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default BarChartCard
