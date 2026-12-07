import type { ProposalStatus } from '@/types/proposal'

// Classes copiadas do modelo pages_models/gerencia/proposta_comercial.

export const glassPanelClass =
  'rounded-xl bg-light-surface-container-lowest/85 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm'

export const secondaryButtonClass =
  'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-light-surface-container-low border border-light-outline-variant/60 text-light-on-surface font-body text-label-md font-semibold hover:bg-light-surface-variant/60 transition-colors disabled:opacity-60 disabled:hover:bg-light-surface-container-low'

export const primaryButtonClass =
  'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-md font-semibold shadow-sm hover:bg-light-primary-container transition-colors disabled:opacity-60 disabled:hover:bg-light-primary'

export const searchInputClass =
  'w-full pl-9 pr-3 py-2 rounded-md border-light-outline-variant/60 bg-light-surface-container-low font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary'

export const filterSelectClass =
  'py-1.5 pr-8 rounded-md border-light-outline-variant/60 bg-light-surface-container-low font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary'

export const cardClass =
  'p-4 rounded-xl bg-light-surface-container-lowest/90 backdrop-blur-xl border border-light-outline-variant/50 shadow-sm flex flex-col justify-between gap-3.5'

export const footerIconButtonClass =
  'w-7 h-7 rounded-md hover:bg-light-surface-container-low hover:text-light-on-surface inline-flex items-center justify-center transition-colors disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-light-on-surface-variant'

export const footerDangerButtonClass =
  'w-7 h-7 rounded-md hover:bg-light-error-container hover:text-light-on-error-container inline-flex items-center justify-center transition-colors disabled:opacity-50'

/** O modelo só mostra "enviada" (verde); os demais status seguem a mesma forma de selo. */
export const STATUS_BADGE_CLASS: Record<ProposalStatus, string> = {
  rascunho: 'bg-light-surface-container-high text-light-on-surface-variant',
  enviada: 'bg-success-container text-on-success-container',
  aceita: 'bg-light-primary text-light-on-primary',
  recusada: 'bg-light-error-container text-light-on-error-container',
}

export const statusBadgeBaseClass = 'px-2.5 py-0.5 rounded-full font-body text-label-sm font-semibold shrink-0'

/** Selo "Em breve" dos botões que dependem do montador de propostas. */
export const soonChipClass =
  'px-1.5 py-0.5 rounded-full bg-light-surface-variant text-light-on-surface-variant font-body text-label-sm font-medium'

// ---------- Montador ----------
// Classes copiadas do modelo corretores/montador_de_propostas_comerciais_jpaiva_imob_corretor.

export const montadorLabelClass = 'font-body text-label-md text-light-on-surface'

export function montadorFieldClass(hasError: boolean, extra = 'bg-light-surface-container-low font-body'): string {
  const border = hasError ? 'border-light-error' : 'border-light-outline-variant/60'
  return `w-full px-3 py-2 rounded-md ${border} ${extra} text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-light-primary disabled:opacity-70`
}

export const montadorErrorClass = 'font-body text-label-sm font-medium text-light-error'

export const outlineButtonClass =
  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-variant/70 font-body text-label-md font-medium transition-colors disabled:opacity-60'

export const solidButtonClass =
  'inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md font-semibold shadow-sm transition-colors disabled:opacity-60'
