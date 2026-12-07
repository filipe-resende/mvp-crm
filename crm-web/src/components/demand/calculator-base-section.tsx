import type { DemandPlan } from '@/types/demand'
import { formatCurrency, formatInteger } from '@/components/dashboard/dashboard-format'
import { panelClass } from './demand-styles'

export type TargetSource = 'equipe' | 'individual'

interface CalculatorBaseSectionProps {
  plan: DemandPlan
  source: TargetSource
  ticketDraft: string
  ticket: number
  onTicketChange: (value: string) => void
}

const SOURCE_LABEL: Record<TargetSource, string> = {
  equipe: 'Meta da Equipe',
  individual: 'Meta Individual',
}

function CalculatorBaseSection({ plan, source, ticketDraft, ticket, onTicketChange }: CalculatorBaseSectionProps) {
  return (
    <section aria-label="Alvo Base da Calculadora de Demanda" className={`${panelClass} flex flex-col justify-between gap-4`}>
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">
          attach_money
        </span>
        <h2 className="font-headline text-title-lg text-light-on-surface">Alvo Base da Calculadora de Demanda</h2>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-label-md text-light-on-surface-variant">VGV Alvo Considerado</span>
            <span className="font-mono text-label-md font-bold text-light-primary tabular-nums">
              {formatCurrency(plan.targetVgv)}
            </span>
          </div>
          <div className="px-3.5 py-2.5 rounded-md bg-light-surface-container-low border border-light-outline-variant/50 flex items-center justify-between gap-3">
            <span className="font-mono text-body-md font-bold text-light-on-surface tabular-nums">
              {formatCurrency(plan.targetVgv)}
            </span>
            <span className="px-2 py-0.5 rounded bg-light-surface-container text-light-on-surface-variant font-body text-label-sm uppercase tracking-wider">
              {SOURCE_LABEL[source]}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="input-ticket-medio" className="font-body text-label-md text-light-on-surface-variant">
              Ticket Médio Estimado por Unidade (R$)
            </label>
            <span className="font-mono text-label-md font-bold text-light-primary tabular-nums">
              {formatCurrency(ticket)}
            </span>
          </div>
          <div className="px-3.5 py-1.5 rounded-md bg-light-surface-container-low border border-light-outline-variant/50 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 flex-1">
              <span className="font-mono text-body-md font-bold text-light-on-surface">R$</span>
              <input
                id="input-ticket-medio"
                type="number"
                min={50000}
                step={50000}
                inputMode="numeric"
                value={ticketDraft}
                onChange={(event) => onTicketChange(event.target.value)}
                className="w-full border-0 bg-transparent p-0 font-mono text-body-md font-bold text-light-on-surface focus:ring-0 tabular-nums"
              />
            </div>
            <span className="px-2 py-0.5 rounded bg-light-surface-container text-light-on-surface-variant font-body text-label-sm uppercase tracking-wider shrink-0">
              Fixo
            </span>
          </div>
        </div>

        <div className="px-3.5 py-3 rounded-md bg-light-surface-container-low border border-light-outline-variant/40 flex items-center justify-between gap-3">
          <span className="font-body text-body-sm text-light-on-surface-variant">Unidades Vendidas Necessárias:</span>
          <span className="font-headline text-title-lg font-bold text-light-primary tabular-nums">
            {formatInteger(plan.units)} un.
          </span>
        </div>
      </div>
    </section>
  )
}

export default CalculatorBaseSection
