import type { InviteCode, UserAccount } from '@/types/settings'
import type { BrokerStats, NewMemberInput } from '@/types/team'
import { toSaoPauloIsoString } from '@/utils/format'
import { generateInviteCode, INVITE_CODE_MAX_USES } from '@/utils/invite-codes'
import { apiDelete, apiGet, apiPatch, apiPost } from './api'
import { fetchAccounts, fetchInviteCodes } from './settings.service'

export interface TeamData {
  accounts: UserAccount[]
  inviteCodes: InviteCode[]
  statsByBroker: Map<string, BrokerStats>
}

export async function fetchTeamData(): Promise<TeamData> {
  const [accounts, inviteCodes, stats] = await Promise.all([
    fetchAccounts(),
    fetchInviteCodes(),
    apiGet<BrokerStats[]>('/brokerStats'),
  ])
  return { accounts, inviteCodes, statsByBroker: new Map(stats.map((item) => [item.id, item])) }
}

/** Equipe (o gerente dono dela), para o filtro "Equipe" do Dashboard e dos Relatórios. */
export interface Team {
  id: string
  name: string
}

/** Equipes ativas: a lista é aberta a todos os cargos (todo mundo filtra por qualquer equipe). */
export function fetchTeams(): Promise<Team[]> {
  return apiGet<Team[]>('/teams')
}

export async function deleteAccount(id: string): Promise<void> {
  await apiDelete(`/accounts/${id}`)
}

/** Conta ativa ganha login com a senha inicial (a API guarda só o hash) e, se corretor, entra na equipe de quem cadastra (ou na escolhida, para quem vê todas). */
export function createMember(input: NewMemberInput): Promise<UserAccount> {
  const account: Omit<UserAccount, 'id'> & { password: string } = {
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    password: input.password,
    role: input.role,
    status: 'ativo',
    phone: input.phone.trim() || null,
    creci: input.creci.trim() || null,
    createdAt: toSaoPauloIsoString(new Date()),
    brokerId: null,
    userId: null,
    passwordResetRequestedAt: null,
  }
  return apiPost<UserAccount>(
    '/accounts',
    input.role === 'corretor' && input.managerId ? { ...account, managerId: input.managerId } : account,
  )
}

export function createInviteCode(existing: InviteCode[]): Promise<InviteCode> {
  const code: Omit<InviteCode, 'id'> = {
    code: generateInviteCode(existing.map((item) => item.code)),
    uses: 0,
    maxUses: INVITE_CODE_MAX_USES,
    isDefault: false,
    createdAt: toSaoPauloIsoString(new Date()),
    revokedAt: null,
  }
  return apiPost<InviteCode>('/inviteCodes', code)
}

export function revokeInviteCode(id: string): Promise<InviteCode> {
  return apiPatch<InviteCode>(`/inviteCodes/${id}`, { revokedAt: toSaoPauloIsoString(new Date()) })
}
