import type { AppointmentKind, AppointmentStatus, ScheduleShiftKind } from '@/types/agenda'

export const surfacePanelClass =
  'rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/50 shadow-sm'

export const filterSelectClass =
  'rounded-md border-light-outline-variant/60 bg-light-surface-container-lowest py-2 pl-3 pr-8 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary shadow-sm'

/** Cor do cartão na grade conforme o tipo de compromisso. */
export const KIND_CARD_CLASS: Record<AppointmentKind, string> = {
  visita: 'bg-light-surface-variant text-light-primary border-light-primary/30',
  proposta: 'bg-warning-container text-on-warning-container border-warning/40',
  stand: 'bg-success-container text-on-success-container border-success/40',
  retorno: 'bg-light-surface-container-high text-light-on-surface border-light-outline-variant/60',
}

export const KIND_DOT_CLASS: Record<AppointmentKind, string> = {
  visita: 'bg-light-primary',
  proposta: 'bg-warning',
  stand: 'bg-success',
  retorno: 'bg-light-outline',
}

export const STATUS_BADGE_CLASS: Record<AppointmentStatus, string> = {
  agendada: 'bg-light-surface-variant text-light-primary',
  confirmada: 'bg-success-container text-on-success-container',
  realizada: 'bg-light-primary text-light-on-primary',
  'nao-compareceu': 'bg-light-error-container text-light-on-error-container',
  cancelada: 'bg-light-surface-container-high text-light-on-surface-variant line-through',
}

export const STATUS_ICON: Record<AppointmentStatus, string | null> = {
  agendada: null,
  confirmada: 'check_circle',
  realizada: 'task_alt',
  'nao-compareceu': 'person_off',
  cancelada: 'block',
}

export const badgeClass = 'inline-flex items-center px-2 py-0.5 rounded-full font-body text-label-sm'

/** Faixa do turno de escala na grade: fundo claro com o fio colorido do tipo à esquerda. */
export const SHIFT_BAR_CLASS: Record<ScheduleShiftKind, string> = {
  'acao-externa': 'border-l-warning bg-warning-container/70 text-on-warning-container',
  blip: 'border-l-light-primary bg-light-surface-variant/70 text-light-primary',
  'reuniao-mensal': 'border-l-success bg-success-container/60 text-on-success-container',
  espontaneo: 'border-l-light-secondary bg-light-secondary-container/60 text-light-on-secondary-container',
  outros: 'border-l-light-outline bg-light-surface-container text-light-on-surface-variant',
}

export const SHIFT_ICON: Record<ScheduleShiftKind, string> = {
  'acao-externa': 'campaign',
  blip: 'chat',
  'reuniao-mensal': 'groups',
  espontaneo: 'bolt',
  outros: 'more_horiz',
}
