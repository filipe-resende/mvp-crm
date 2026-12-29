import type { Lead } from '@/types/pipeline'
import type {
  AccountStatus,
  InviteCode,
  ManagerProfile,
  ManagerProfileInput,
  MetaAdsConnectionTest,
  MetaAdsSettings,
  ReceivedSheet,
  ReceivedSheets,
  RouletteDay,
  TeamSheetSummary,
  UserAccount,
} from '@/types/settings'
import { toSaoPauloIsoString } from '@/utils/format'
import { getTodayDate, isPoolLead, POOL_STAGE_ID } from '@/utils/roulette'
import { startSession } from './auth.service'
import { ApiError, apiDelete, apiGet, apiPatch, apiPost, apiPut } from './api'
import { fetchRouletteDay } from './roulette.service'
import { updateSession } from './session.service'

export class InvalidCurrentPasswordError extends Error {
  constructor() {
    super('A senha atual informada não confere.')
    this.name = 'InvalidCurrentPasswordError'
  }
}

interface UserRecord {
  id: string
  name: string
  email: string
  phone?: string | null
  creci?: string | null
  whatsappConnected?: boolean
}

function toManagerProfile(user: UserRecord): ManagerProfile {
  return {
    id: String(user.id),
    name: user.name,
    email: user.email,
    phone: user.phone ?? '',
    creci: user.creci ?? '',
    whatsappConnected: user.whatsappConnected ?? false,
  }
}

export async function fetchManagerProfile(userId: string): Promise<ManagerProfile> {
  return toManagerProfile(await apiGet<UserRecord>(`/users/${userId}`))
}

export async function updateManagerProfile(
  userId: string,
  input: ManagerProfileInput,
): Promise<ManagerProfile> {
  const body: ManagerProfileInput = {
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    creci: input.creci.trim(),
  }
  const updated = await apiPatch<UserRecord>(`/users/${userId}`, body)
  updateSession({ name: updated.name, email: updated.email })
  return toManagerProfile(updated)
}

/** Senha padrão de cadastro de membro: a API não aceita como senha nova. */
export const DEFAULT_MEMBER_PASSWORD = 'Skip@Pass'

/**
 * Troca a senha (PUT /api/users/{id}/password). A API confere a senha atual comparando o hash
 * e responde 400 quando ela não confere; a senha nunca é gravada em texto. A troca encerra as outras sessões e a
 * API devolve um login novo, que substitui o token da sessão atual.
 */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  let body: unknown
  try {
    body = await apiPut<unknown>(`/users/${userId}/password`, { currentPassword, newPassword })
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) throw new InvalidCurrentPasswordError()
    throw error
  }
  startSession(body)
}

export async function fetchAccounts(): Promise<UserAccount[]> {
  const accounts = await apiGet<UserAccount[]>('/accounts')
  return [...accounts].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export function updateAccountStatus(id: string, status: AccountStatus): Promise<UserAccount> {
  return apiPatch<UserAccount>(`/accounts/${id}`, { status })
}

/** Registra a solicitação de redefinição; o envio do link/senha temporária é responsabilidade do backend. */
export function requestPasswordReset(id: string): Promise<UserAccount> {
  return apiPatch<UserAccount>(`/accounts/${id}`, {
    passwordResetRequestedAt: toSaoPauloIsoString(new Date()),
  })
}

export async function fetchInviteCodes(): Promise<InviteCode[]> {
  const codes = await apiGet<InviteCode[]>('/inviteCodes')
  return [...codes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** `managerId`: equipe da planilha, para quem vê todas as equipes (gerente e corretor usam a própria). */
export function fetchMetaAdsSettings(managerId?: string): Promise<MetaAdsSettings> {
  return apiGet<MetaAdsSettings>('/metaAdsSettings', managerId ? { managerId } : undefined)
}

/** Planilhas lidas que o usuário vê (as da equipe dele, ou todas para quem vê todas as equipes). */
export function fetchTeamSheets(): Promise<TeamSheetSummary[]> {
  return apiGet<TeamSheetSummary[]>('/metaAdsSettings/sheets')
}

/** Apaga os leads importados da planilha, que continua sendo lida; devolve quantos leads foram apagados. */
export async function deleteSheetLeads(sheetId: string): Promise<number> {
  const { deletedLeads } = await apiDelete<{ deletedLeads: number }>(`/metaAdsSettings/sheets/${encodeURIComponent(sheetId)}/leads`)
  return deletedLeads
}

/** Planilhas que chegaram por compartilhamento com a service account (pendentes e ligadas nos últimos 7 dias). */
export function fetchReceivedSheets(): Promise<ReceivedSheets> {
  return apiGet<ReceivedSheets>('/metaAdsSettings/receivedSheets')
}

/** Adiciona a planilha recebida à equipe, sem tirar as outras (gerente: a dele; quem vê todas informa a equipe). */
/**
 * Adiciona a planilha recebida: à equipe do gerente (sem `managerId`), à equipe escolhida por quem vê todas, ou, com
 * `allTeams`, deixa com o regional (os leads entram sem equipe).
 */
export function linkReceivedSheet(id: string, managerId?: string, allTeams = false): Promise<ReceivedSheet> {
  const body = allTeams ? { allTeams: true } : managerId ? { managerId } : {}
  return apiPost<ReceivedSheet>(`/metaAdsSettings/receivedSheets/${encodeURIComponent(id)}/link`, body)
}

export function discardReceivedSheet(id: string): Promise<ReceivedSheet> {
  return apiPost<ReceivedSheet>(`/metaAdsSettings/receivedSheets/${encodeURIComponent(id)}/discard`, {})
}

export function updateMetaAdsSettings(
  changes: Partial<Pick<MetaAdsSettings, 'extraTabs' | 'campaignRegions' | 'sheetId'>>,
  managerId?: string,
): Promise<MetaAdsSettings> {
  return apiPatch<MetaAdsSettings>('/metaAdsSettings', managerId ? { ...changes, managerId } : changes)
}

/** Abre a planilha com a chave do servidor e confere abas e cabeçalho; o resultado vem em `success`/`message`. */
export function testMetaAdsConnection(managerId?: string): Promise<MetaAdsConnectionTest> {
  return apiPost<MetaAdsConnectionTest>('/metaAdsSettings/test', managerId ? { managerId } : {})
}

export async function fetchPoolLeads(): Promise<Lead[]> {
  const leads = await apiGet<Lead[]>('/leads', { stageId: POOL_STAGE_ID })
  return leads.filter(isPoolLead)
}

export interface GeneralSettingsData {
  profile: ManagerProfile
  accounts: UserAccount[]
  inviteCodes: InviteCode[]
  rouletteDay: RouletteDay | null
  poolLeads: Lead[]
  metaAds: MetaAdsSettings
}

export async function fetchGeneralSettings(userId: string): Promise<GeneralSettingsData> {
  const [profile, accounts, inviteCodes, rouletteDay, poolLeads, metaAds] = await Promise.all([
    fetchManagerProfile(userId),
    fetchAccounts(),
    fetchInviteCodes(),
    fetchRouletteDay(getTodayDate()),
    fetchPoolLeads(),
    fetchMetaAdsSettings(),
  ])
  return { profile, accounts, inviteCodes, rouletteDay, poolLeads, metaAds }
}
