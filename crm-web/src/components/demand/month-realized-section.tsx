import type { DemandMetrics, GoalTargets } from '@/types/demand'
import { describeProgress } from '@/utils/demand'
import { formatCurrency, formatInteger } from '@/components/dashboard/dashboard-format'
import { panelClass } from './demand-styles'

interface MonthRealizedSectionProps {
  month: string
  metrics: DemandMetrics
  teamTargets: GoalTargets
  /** Vendas necessárias para a meta de VGV da equipe (VGV ÷ ticket médio). */
  teamUnits: number
}

interface RowProps {
  label: string
  value: number
  valueClass: string
  target: number
  targetUnit?: string
  extra?: string
}

function RealizedRow({ label, value, valueClass, target, targetUnit = '', extra }: RowProps) {
  return (
    <article className="px-4 py-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant/40 flex items-center justify-between gap-3">
      <div className="flex flex-col gap-0.5">
        <span className="font-body text-label-sm uppercase tracking-wider text-light-on-surface-variant">{label}</span>
        <span className={`font-headline text-headline-lg tabular-nums ${valueClass}`}>{formatInteger(value)}</span>
        {extra && <span className="font-mono text-mono-sm text-success">{extra}</span>}
      </div>
      <div className="flex flex-col items-end gap-0.5 font-body text-body-sm text-light-on-surface-variant">
        <span>
          Meta: {formatInteger(target)}
          {targetUnit}
        </span>
        <span>{describeProgress(value, target)}</span>
      </div>
    </article>
  )
}

/** Realizado da equipe no mês (base histórica), comparado com a meta da equipe. */
function MonthRealizedSection({ month, metrics, teamTargets, teamUnits }: MonthRealizedSectionProps) {
  return (
    <section
      aria-label="Realizado da Equipe no Mês"
      className={`lg:col-span-4 ${panelClass} flex flex-col justify-between gap-3.5`}
    >
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-title-md text-light-primary shrink-0" aria-hidden="true">
          trending_up
        </span>
        <h2 className="font-headline text-title-md text-light-on-surface">Realizado da Equipe no Mês ({month})</h2>
      </div>

      <div className="flex flex-col gap-2.5 flex-1 justify-between">
        <RealizedRow
          label="Visitas Realizadas"
          value={metrics.visitsDone}
          valueClass="text-light-primary"
          target={teamTargets.visitsTarget}
        />
        <RealizedRow
          label="Pastas em Negociação"
          value={metrics.folders}
          valueClass="text-on-warning-container"
          target={teamTargets.foldersTarget}
        />
        <RealizedRow
          label="Vendas Concluídas"
          value={metrics.sales}
          valueClass="text-success"
          target={teamUnits}
          targetUnit=" un."
          extra={`${formatCurrency(metrics.salesValue)} VGV`}
        />
      </div>
    </section>
  )
}

export default MonthRealizedSection
