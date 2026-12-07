import type { LaunchUnitStatus } from '@/types/launch'

// Classes copiadas dos modelos pages_models/gerencia/lan_amentos_... e novo_lan_amento_...

export const searchInputClass =
  'w-full pl-10 pr-4 py-2.5 rounded-lg bg-light-surface-container-lowest/90 border border-light-outline-variant/60 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-light-primary shadow-sm'

export const statusFilterClass =
  'sm:w-52 py-2.5 px-3.5 rounded-lg bg-light-surface-container-lowest/90 border border-light-outline-variant/60 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary shadow-sm'

export const primaryButtonClass =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-accent text-light-on-surface font-body text-label-lg font-semibold shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60'

export const cardClass =
  'h-full rounded-2xl bg-light-surface-container-lowest/90 backdrop-blur-xl border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col'

export const iconButtonClass =
  'w-8 h-8 rounded-md text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface inline-flex items-center justify-center transition-colors disabled:opacity-60'

export const dangerIconButtonClass =
  'w-8 h-8 rounded-md text-light-on-surface-variant hover:bg-light-error-container hover:text-light-on-error-container inline-flex items-center justify-center transition-colors disabled:opacity-60'

// ---------- Formulário do modal ----------

export const labelTextClass = 'font-body text-label-md font-semibold text-light-on-surface'

const fieldBase =
  'w-full rounded-lg bg-light-surface-container-low text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-light-primary'

export function fieldClass(hasError: boolean, variant: 'text' | 'number' | 'compact' | 'small' | 'url' = 'text'): string {
  const border = hasError ? 'border-light-error' : 'border-light-outline-variant/60'
  const type = {
    text: 'px-3 py-2 font-body text-body-md',
    small: 'px-3 py-2 font-body text-body-sm',
    url: 'px-3 py-2 font-mono text-body-sm',
    number: 'px-3 py-2 font-mono text-body-md tabular-nums',
    compact: 'px-2.5 py-2 font-mono text-body-md tabular-nums',
  }[variant]
  return `${fieldBase} ${type} ${border}`
}

export const errorTextClass = 'font-body text-label-sm font-medium text-light-error'

export const cancelButtonClass =
  'px-4 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-label-lg font-medium text-light-on-surface hover:bg-light-surface-container-low transition-colors disabled:opacity-60'

export const submitButtonClass =
  'px-5 py-2 rounded-lg bg-accent text-light-on-surface font-body text-label-lg font-semibold shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60'

// ---------- Espelho de vendas ----------

export const UNIT_DOT_CLASS: Record<LaunchUnitStatus, string> = {
  disponivel: 'bg-success',
  reservada: 'bg-warning',
  vendida: 'bg-light-outline',
}

export const UNIT_TEXT_CLASS: Record<LaunchUnitStatus, string> = {
  disponivel: 'text-on-success-container',
  reservada: 'text-on-warning-container',
  vendida: 'text-light-on-surface-variant',
}

export const UNIT_TILE_CLASS: Record<LaunchUnitStatus, string> = {
  disponivel: 'bg-success-container/60 border-success/40',
  reservada: 'bg-warning-container/60 border-warning/40',
  vendida: 'bg-light-surface-container-high border-light-outline-variant/60',
}
