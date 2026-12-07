import { parseAmount, type TargetsDraft } from '@/utils/demand'
import { formatCurrency } from '@/components/dashboard/dashboard-format'
import { panelClass } from './demand-styles'
import GoalFields, { type GoalFieldConfig } from './goal-fields'

const INDIVIDUAL_FIELDS: GoalFieldConfig[] = [
  {
    field: 'vgvTarget',
    label: 'Meta VGV (R$)',
    icon: 'attach_money',
    toneClass: 'text-light-primary',
    hint: 'Alvo individual de faturamento',
    step: 50000,
  },
  {
    field: 'visitsTarget',
    label: 'Meta Visitas',
    icon: 'event_available',
    toneClass: 'text-light-primary',
    hint: 'Agendadas / realizadas com clientes',
    step: 1,
    unit: { singular: 'visita', plural: 'visitas' },
  },
  {
    field: 'foldersTarget',
    label: 'Meta Pasta',
    icon: 'folder',
    toneClass: 'text-on-warning-container',
    hint: 'Dossiês e propostas montadas',
    step: 1,
    unit: { singular: 'pasta', plural: 'pastas' },
  },
]

interface IndividualGoalSectionProps {
  draft: TargetsDraft
  teamVgv: number
  isSaving: boolean
  onChange: (field: keyof TargetsDraft, value: string) => void
  onSave: () => void
}

function IndividualGoalSection({ draft, teamVgv, isSaving, onChange, onSave }: IndividualGoalSectionProps) {
  const myVgv = parseAmount(draft.vgvTarget)
  const share = teamVgv > 0 ? Math.min(100, Math.round((myVgv / teamVgv) * 100)) : 0

  return (
    <section aria-label="Sua Meta Individual" className={`lg:col-span-8 ${panelClass} flex flex-col justify-between gap-4`}>
      <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-light-surface-container-low border border-light-outline-variant/50 text-light-on-surface-variant flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">person</span>
          </div>
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2 className="font-headline text-headline-md text-light-on-surface">Sua Meta Individual</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Defina seus alvos pessoais do mês — cálculo de demanda utiliza esses valores.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={isSaving}
          onClick={onSave}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md shadow-sm hover:bg-light-primary-container transition-colors shrink-0 whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">save</span>
          <span>{isSaving ? 'Salvando...' : 'Salvar Meta Individual'}</span>
        </button>
      </div>

      <GoalFields
        variant="light"
        idPrefix="meta-individual"
        fields={INDIVIDUAL_FIELDS}
        draft={draft}
        disabled={isSaving}
        onChange={onChange}
      />

      <div className="p-3.5 rounded-lg bg-light-surface-container-low/90 border border-light-outline-variant/40 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-body text-label-md text-light-on-surface-variant">
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">layers</span>
            <span>Participação na Meta da Equipe (Referência):</span>
          </span>
          <span className="font-body text-label-md font-semibold text-light-on-surface">
            {teamVgv > 0 ? `${share}% da meta da equipe` : 'Meta de equipe não definida'}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Participação na meta da equipe"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={share}
          className="w-full h-1.5 rounded-full bg-light-surface-container overflow-hidden"
        >
          <div className="h-full rounded-full bg-light-primary transition-all" style={{ width: `${share}%` }} />
        </div>
        <div className="flex items-center justify-between font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
          <span>Sua Meta: {formatCurrency(myVgv)}</span>
          <span>Equipe: {formatCurrency(teamVgv)}</span>
        </div>
      </div>
    </section>
  )
}

export default IndividualGoalSection
