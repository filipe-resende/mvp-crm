import type { TargetsDraft } from '@/utils/demand'
import { parseAmount } from '@/utils/demand'
import { formatCurrency, formatInteger } from '@/components/dashboard/dashboard-format'
import { darkFieldCardClass, darkNumberInputClass, lightFieldCardClass, lightNumberInputClass } from './demand-styles'

type TargetField = keyof TargetsDraft

export interface GoalFieldConfig {
  field: TargetField
  label: string
  icon: string
  /** Cor do ícone e do valor em destaque. */
  toneClass: string
  hint: string
  step: number
  unit?: { singular: string; plural: string }
}

interface GoalFieldsProps {
  variant: 'dark' | 'light'
  idPrefix: string
  fields: GoalFieldConfig[]
  draft: TargetsDraft
  disabled: boolean
  onChange: (field: TargetField, value: string) => void
  /** Só leitura (meta da equipe vista pelo corretor): o valor aparece numa caixa, sem campo editável. */
  readOnly?: boolean
}

function formatValue(config: GoalFieldConfig, raw: string): string {
  const value = parseAmount(raw)
  if (!config.unit) return formatCurrency(value)
  return `${formatInteger(value)} ${value === 1 ? config.unit.singular : config.unit.plural}`
}

/** Os três campos de meta (VGV, visitas, pastas), no visual escuro (equipe) ou claro (individual). */
function GoalFields({ variant, idPrefix, fields, draft, disabled, onChange, readOnly = false }: GoalFieldsProps) {
  const isDark = variant === 'dark'
  return (
    <div className={`grid grid-cols-1 md:grid-cols-3 ${isDark ? 'gap-4' : 'gap-3.5'} items-stretch`}>
      {fields.map((config) => {
        const id = `${idPrefix}-${config.field}`
        const display = formatValue(config, draft[config.field])
        return (
          <label key={config.field} htmlFor={readOnly ? undefined : id} className={isDark ? darkFieldCardClass : lightFieldCardClass}>
            {isDark ? (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-body text-label-md text-dark-on-surface-variant">
                  <span className={`material-symbols-outlined text-body-md ${config.toneClass}`} aria-hidden="true">
                    {config.icon}
                  </span>
                  <span>{config.label}</span>
                </span>
                <span className={`font-mono text-label-md font-bold tabular-nums ${config.toneClass}`}>{display}</span>
              </div>
            ) : (
                <div className="flex flex-col gap-1">
                  <span className="inline-flex items-center gap-1 font-body text-label-md text-light-on-surface-variant">
                    <span className={`material-symbols-outlined text-body-md ${config.toneClass}`} aria-hidden="true">
                      {config.icon}
                    </span>
                    <span>{config.label}</span>
                  </span>
                  <span className={`font-headline text-title-lg font-bold tabular-nums ${config.toneClass}`}>{display}</span>
                </div>
            )}
            {readOnly ? (
              <span
                className={`px-3 py-2 rounded-md font-mono text-title-md tabular-nums ${
                  isDark
                    ? 'bg-dark-surface-container-high/80 border border-dark-outline-variant/40 text-dark-on-surface-variant'
                    : 'bg-light-surface-container border border-light-outline-variant/40 text-light-on-surface-variant'
                }`}
              >
                {formatInteger(parseAmount(draft[config.field]))}
              </span>
            ) : (
            <input
              id={id}
              type="number"
              min={0}
              step={config.step}
              inputMode="numeric"
              disabled={disabled}
              value={draft[config.field]}
              onChange={(event) => onChange(config.field, event.target.value)}
              className={isDark ? darkNumberInputClass : lightNumberInputClass}
            />
            )}
            <span
              className={`font-body text-body-sm ${isDark ? 'text-dark-on-surface-variant' : 'text-light-on-surface-variant'}`}
            >
              {config.hint}
            </span>
          </label>
        )
      })}
    </div>
  )
}

export default GoalFields
