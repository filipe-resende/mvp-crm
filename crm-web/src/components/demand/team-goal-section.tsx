import type { TargetsDraft } from '@/utils/demand'
import GoalFields, { type GoalFieldConfig } from './goal-fields'

const TEAM_FIELDS: GoalFieldConfig[] = [
  {
    field: 'vgvTarget',
    label: 'Meta VGV da Equipe (R$)',
    icon: 'attach_money',
    toneClass: 'text-accent',
    hint: 'Volume Geral de Vendas planejado para o time',
    step: 100000,
  },
  {
    field: 'visitsTarget',
    label: 'Meta Visitas da Equipe',
    icon: 'event_available',
    toneClass: 'text-dark-primary',
    hint: 'Total de visitas de clientes nos empreendimentos',
    step: 1,
    unit: { singular: 'visita', plural: 'visitas' },
  },
  {
    field: 'foldersTarget',
    label: 'Meta Pasta da Equipe',
    icon: 'folder',
    toneClass: 'text-dark-secondary',
    hint: 'Pastas/propostas de crédito montadas no mês',
    step: 1,
    unit: { singular: 'pasta', plural: 'pastas' },
  },
]

interface TeamGoalSectionProps {
  month: string
  draft: TargetsDraft
  isSaving: boolean
  onChange: (field: keyof TargetsDraft, value: string) => void
  onSave: () => void
  /** Corretor: meta definida pela gerência, só leitura (sem salvar). */
  readOnly?: boolean
}

function TeamGoalSection({ month, draft, isSaving, onChange, onSave, readOnly = false }: TeamGoalSectionProps) {
  return (
    <section
      aria-label="Meta da Equipe"
      className="p-5 rounded-xl bg-dark-surface-container text-dark-on-surface border border-dark-outline-variant/60 shadow-md flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-accent/15 border border-accent/40 text-accent flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">group</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-headline text-headline-md text-dark-on-surface">Meta da Equipe</h2>
              <span className="px-2 py-0.5 rounded-full bg-dark-surface-container-high border border-dark-outline-variant/60 font-body text-label-sm uppercase tracking-wider text-dark-on-surface">
                Global
              </span>
              {readOnly && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-accent/15 border border-accent/40 font-body text-label-sm text-dark-secondary">
                  <span className="material-symbols-outlined text-body-sm" aria-hidden="true">lock</span>
                  <span>Somente Leitura</span>
                </span>
              )}
            </div>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              {readOnly
                ? 'Meta global definida pela gerência como referência para a equipe.'
                : 'Definida por você para alinhar o objetivo coletivo da equipe de vendas.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="px-3 py-1 rounded-full bg-dark-surface-container-high border border-dark-outline-variant/60 font-mono text-mono-sm text-dark-on-surface tabular-nums">
            Mês: {month}
          </span>
          {!readOnly && (
            <button
              type="button"
              disabled={isSaving}
              onClick={onSave}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-accent text-light-on-surface font-body text-label-md font-semibold shadow-sm hover:opacity-90 transition-opacity shrink-0 whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">save</span>
              <span>{isSaving ? 'Salvando...' : 'Salvar Meta da Equipe'}</span>
            </button>
          )}
        </div>
      </div>

      <GoalFields
        variant="dark"
        idPrefix="meta-equipe"
        fields={TEAM_FIELDS}
        draft={draft}
        disabled={isSaving}
        onChange={onChange}
        readOnly={readOnly}
      />
    </section>
  )
}

export default TeamGoalSection
