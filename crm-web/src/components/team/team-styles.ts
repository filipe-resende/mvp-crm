import type { AccountRole } from '@/types/settings'

export const surfaceCardClass =
  'rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm'

export const memberCardClass = `p-4 ${surfaceCardClass} flex flex-col xl:flex-row xl:items-center justify-between gap-4`

export const currentMemberCardClass =
  'p-4 rounded-lg bg-light-surface-container-lowest/85 backdrop-blur-xl border border-light-primary/35 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4'

export const pendingCardClass =
  'p-4 rounded-lg bg-warning-container/25 backdrop-blur-xl border border-warning/40 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4'

export const avatarBaseClass =
  'w-11 h-11 rounded-full font-headline text-title-md inline-flex items-center justify-center shrink-0'

export const ROLE_AVATAR_CLASS: Record<AccountRole, string> = {
  corretor: 'bg-light-primary text-light-on-primary',
  gerente: 'bg-light-primary-container text-light-on-primary',
  'gerente-regional': 'bg-light-primary-container text-light-on-primary',
  diretor: 'bg-light-primary-container text-light-on-primary',
  superadmin: 'bg-light-secondary text-light-on-secondary',
}

export const ROLE_BADGE_CLASS: Record<AccountRole, string> = {
  corretor: 'bg-light-surface-variant text-light-primary',
  gerente: 'bg-light-primary text-light-on-primary',
  'gerente-regional': 'bg-accent text-light-on-primary',
  diretor: 'bg-warning-container text-on-warning-container',
  superadmin: 'bg-light-primary text-light-on-primary',
}

export const ROLE_LABEL: Record<AccountRole, string> = {
  corretor: 'Corretor',
  gerente: 'Gerente',
  'gerente-regional': 'Gerente Regional',
  diretor: 'Diretor',
  superadmin: 'Superadmin',
}

export const badgeClass = 'px-2 py-0.5 rounded-full font-body text-label-sm'

export const memberActionClass =
  'px-2.5 py-1.5 rounded-md font-body text-label-sm disabled:opacity-60 disabled:cursor-not-allowed'

export const headerButtonClass =
  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md font-body text-label-md shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed'
