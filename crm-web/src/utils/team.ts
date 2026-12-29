import type { AccountRole, UserAccount } from '@/types/settings'
import type { BrokerStats, NewMemberInput, TeamTab } from '@/types/team'
import { isValidPhone } from './phone'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const DEFAULT_MEMBER_PASSWORD = 'Skip@Pass'
export const MIN_PASSWORD_LENGTH = 8

export const TEAM_TABS: TeamTab[] = ['equipe', 'pendentes', 'convites']

/**
 * Cargos que cada cargo pode cadastrar: gerente, só corretores; gerente regional, gerentes e corretores; diretor e
 * superadmin, todos. Corretor não cadastra ninguém (a API aplica a mesma regra).
 */
export function getAssignableRoles(role: string | undefined): AccountRole[] {
  switch (role) {
    case 'gerente':
      return ['corretor']
    case 'gerente-regional':
      return ['corretor', 'gerente']
    case 'diretor':
    case 'superadmin':
      return ['corretor', 'gerente', 'gerente-regional', 'diretor', 'superadmin']
    default:
      return []
  }
}

export function parseTeamTab(value: string | null): TeamTab {
  return TEAM_TABS.find((tab) => tab === value) ?? 'equipe'
}

/** Membros exibidos na aba "Equipe Ativa": tudo, exceto cadastros reprovados. */
export function isTeamMember(account: UserAccount): boolean {
  return account.status !== 'reprovado'
}

export function formatMemberContact(account: UserAccount): string {
  return [account.creci ? `CRECI: ${account.creci}` : 'Sem CRECI', account.email, account.phone]
    .filter(Boolean)
    .join(' • ')
}

/** Opção do filtro de gerente para os corretores que não estão em nenhuma equipe. */
export const NO_MANAGER_FILTER = 'sem-gerente'

/** Equipe do gerente escolhido: ele mesmo e os corretores dele. Vazio = todos. */
export function matchesManagerFilter(account: UserAccount, managerId: string): boolean {
  if (!managerId) return true
  if (managerId === NO_MANAGER_FILTER) return account.role === 'corretor' && !account.managerId
  return account.id === managerId || account.managerId === managerId
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

export function matchesMemberSearch(account: UserAccount, query: string): boolean {
  const needle = normalize(query.trim())
  if (!needle) return true
  const haystack = [account.name, account.email, account.creci, account.phone, account.role]
    .filter(Boolean)
    .join(' ')
  return normalize(haystack).includes(needle)
}

export const EMPTY_STATS: Omit<BrokerStats, 'id'> = { activeLeads: 0, hotLeads: 0, closings: 0 }

export function getMemberStats(
  account: UserAccount,
  statsByBroker: ReadonlyMap<string, BrokerStats>,
): Omit<BrokerStats, 'id'> {
  return (account.brokerId && statsByBroker.get(account.brokerId)) || EMPTY_STATS
}

export type NewMemberErrors = Partial<Record<keyof NewMemberInput, string>>

export function validateNewMember(input: NewMemberInput, existingEmails: string[]): NewMemberErrors {
  const errors: NewMemberErrors = {}
  const email = input.email.trim().toLowerCase()
  if (input.name.trim().length < 3) errors.name = 'Informe o nome completo.'
  if (!EMAIL_PATTERN.test(email)) {
    errors.email = 'Informe um e-mail válido.'
  } else if (existingEmails.some((existing) => existing.toLowerCase() === email)) {
    errors.email = 'Já existe uma conta com este e-mail.'
  }
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `A senha deve ter no mínimo ${MIN_PASSWORD_LENGTH} caracteres.`
  }
  if (input.phone.trim() && !isValidPhone(input.phone)) errors.phone = 'Telefone inválido.'
  return errors
}
