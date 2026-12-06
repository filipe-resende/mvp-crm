import type { ReactNode } from 'react'
import type { DistributionRow } from '../../types/reports'
import { formatPercentage } from '../../utils/reports'
import { reportCardClass } from './report-styles'

interface DistributionListProps {
  title: string
  subtitle: string
  rows: DistributionRow[]
  action: ReactNode
  variant: 'origin' | 'region'
}

function DistributionList({ title, subtitle, rows, action, variant }: DistributionListProps) {
  const isRegion = variant === 'region'
  return (
    <section className={reportCardClass}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-headline-md text-light-on-surface">{title}</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">{subtitle}</p>
        </div>
        <div className="print:hidden">{action}</div>
      </div>

      <div
        className={`flex flex-col divide-y divide-light-outline-variant/40 ${
          isRegion ? 'max-h-[540px] overflow-y-auto pr-1 print:max-h-none' : ''
        }`}
      >
        {rows.length === 0 && (
          <p className="py-4 text-center font-body text-body-sm text-light-on-surface-variant">
            Nenhum lead no período.
          </p>
        )}
        {rows.map((row) => {
          const highlight = !isRegion && row.sales > 0
          return (
            <div key={row.key} className="py-2 flex items-center justify-between gap-2 text-body-sm">
              <div>
                <span className="font-medium text-light-on-surface">{row.label}</span>{' '}
                <span
                  className={`block sm:inline sm:ml-2 ${
                    highlight ? 'text-success font-medium' : 'text-light-on-surface-variant'
                  }`}
                >
                  {isRegion
                    ? `${row.visits} visita(s) • ${row.sales} venda(s)`
                    : `${row.sales} venda(s) • Conv. ${formatPercentage(row.conversion)}`}
                </span>
              </div>
              <span className="font-semibold text-light-on-surface tabular-nums shrink-0">
                {row.count} ({formatPercentage(row.share)})
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default DistributionList
