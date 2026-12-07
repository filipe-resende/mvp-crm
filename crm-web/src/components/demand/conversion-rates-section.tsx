import type { DemandMetrics } from '@/types/demand'
import { formatShortDate } from '@/utils/format'
import { formatInteger, formatPercent } from '@/components/dashboard/dashboard-format'
import { panelClass } from './demand-styles'

interface RateBarProps {
  label: string
  rate: number | null
  textClass: string
  trackClass: string
  fillClass: string
}

function RateBar({ label, rate, textClass, trackClass, fillClass }: RateBarProps) {
  const percent = rate === null ? 0 : Math.round(rate * 100)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-body text-body-sm text-light-on-surface">{label}</span>
        <span className={`font-mono text-body-md font-bold tabular-nums ${textClass}`}>
          {rate === null ? '—' : formatPercent(percent)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className={`relative w-full h-2 rounded-full ${trackClass}`}
      >
        <div className={`h-full rounded-full ${fillClass}`} style={{ width: `${percent}%` }} />
        {rate !== null && (
          <span
            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 border-light-surface-container-lowest shadow-sm ${fillClass}`}
            style={{ left: `${Math.min(percent, 98)}%` }}
          />
        )}
      </div>
    </div>
  )
}

function ConversionRatesSection({ metrics }: { metrics: DemandMetrics }) {
  const isMonthBasis = metrics.ratesBasis === 'mes'
  return (
    <section aria-label="Taxas de Conversão do Funil" className={`${panelClass} flex flex-col justify-between gap-4`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="material-symbols-outlined text-title-md text-light-on-surface-variant shrink-0" aria-hidden="true">
            percent
          </span>
          <h2 className="font-headline text-title-lg text-light-on-surface">Taxas de Conversão do Funil</h2>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-sm shrink-0">
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">check_circle</span>
          <span>Números Reais</span>
        </span>
      </div>

      <div className="flex flex-col gap-4">
        <RateBar
          label="Taxa Lead → Visita Agendada"
          rate={metrics.leadToScheduledRate}
          textClass="text-light-primary"
          trackClass="bg-light-surface-container"
          fillClass="bg-light-primary"
        />
        <RateBar
          label="Taxa Visita Agendada → Visita Realizada"
          rate={metrics.scheduledToVisitedRate}
          textClass="text-light-secondary"
          trackClass="bg-light-surface-variant"
          fillClass="bg-light-secondary"
        />
        <RateBar
          label="Taxa Visita Realizada → Venda Concluída"
          rate={metrics.visitedToSaleRate}
          textClass="text-success"
          trackClass="bg-success-container/60"
          fillClass="bg-success"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-light-outline-variant/30 font-body text-body-sm text-light-on-surface-variant">
        <span>
          {isMonthBasis
            ? 'Taxas calculadas automaticamente pelo histórico do mês.'
            : `Poucos dados no mês: taxas de ${formatShortDate(metrics.ratesFrom)} a ${formatShortDate(metrics.ratesTo)}.`}
        </span>
        <span className="font-mono text-mono-sm font-semibold text-light-on-surface">
          {formatInteger(metrics.ratesLeads)} leads no período
        </span>
      </div>
    </section>
  )
}

export default ConversionRatesSection
