import type { DemandPlan } from '@/types/demand'
import { formatCurrency, formatInteger } from '@/components/dashboard/dashboard-format'
import { monthChipLightClass, panelClass } from './demand-styles'

function formatCount(value: number | null): string {
  return value === null ? '—' : formatInteger(value)
}

function perPeriod(value: number | null, divisor: number, unit: string): string {
  if (value === null || divisor <= 0) return 'Sem taxa de conversão para calcular'
  return `~${formatInteger(Math.ceil(value / divisor))} ${unit}`
}

function RequiredVolumeSection({ plan, month }: { plan: DemandPlan; month: string }) {
  return (
    <section aria-label="Volume Obrigatório para Atingir a Meta" className={`${panelClass} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
              auto_awesome
            </span>
            <h2 className="font-headline text-headline-md text-light-on-surface">Volume Obrigatório para Atingir a Meta</h2>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Para faturar {formatCurrency(plan.targetVgv)} ({formatInteger(plan.units)}{' '}
            {plan.units === 1 ? 'venda' : 'vendas'}) com as taxas reais do período:
          </p>
        </div>
        <span className={monthChipLightClass}>Mês: {month}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        <article className="p-4 rounded-lg bg-light-surface-variant/55 border border-light-primary/25 flex flex-col justify-between gap-2">
          <span className="font-body text-label-sm uppercase tracking-wider font-semibold text-light-primary">
            Leads Necessários
          </span>
          <span className="font-headline text-display-lg text-light-on-surface tabular-nums">{formatCount(plan.leads)}</span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {perPeriod(plan.leads, plan.workingDays, 'novos leads / dia útil')}
          </span>
        </article>

        <article className="p-4 rounded-lg bg-light-surface-variant/45 border border-light-primary/20 flex flex-col justify-between gap-2">
          <span className="font-body text-label-sm uppercase tracking-wider font-semibold text-light-primary">
            Visitas Agendadas
          </span>
          <span className="font-headline text-display-lg text-light-on-surface tabular-nums">
            {formatCount(plan.visitsScheduled)}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {perPeriod(plan.visitsScheduled, plan.workingDays, 'agendamentos / dia útil')}
          </span>
        </article>

        <article className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant/45 flex flex-col justify-between gap-2">
          <span className="font-body text-label-sm uppercase tracking-wider font-semibold text-light-on-surface-variant">
            Visitas Realizadas
          </span>
          <span className="font-headline text-display-lg text-light-on-surface tabular-nums">
            {formatCount(plan.visitsDone)}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {perPeriod(plan.visitsDone, plan.weeks, 'visitas / semana')}
          </span>
        </article>

        <article className="p-4 rounded-lg bg-success-container/50 border border-success/50 flex flex-col justify-between gap-2">
          <span className="font-body text-label-sm uppercase tracking-wider font-semibold text-success">Vendas Fechadas</span>
          <span className="font-headline text-display-lg text-success tabular-nums">{formatInteger(plan.units)}</span>
          <span className="font-body text-body-sm font-medium text-success">Meta de Sucesso 100%</span>
        </article>
      </div>
    </section>
  )
}

export default RequiredVolumeSection
