export type AccountRole = 'corretor' | 'gerente' | 'gerente-regional' | 'diretor' | 'superadmin'

export type AccountStatus = 'pendente' | 'ativo' | 'suspenso' | 'reprovado'

export interface UserAccount {
  id: string
  name: string
  email: string | null
  role: AccountRole
  status: AccountStatus
  phone: string | null
  creci: string | null
  createdAt: string
  brokerId: string | null
  userId: string | null
  passwordResetRequestedAt: string | null
  /** Gerente (conta) da equipe do corretor; null para os demais cargos. */
  managerId?: string | null
}

export interface InviteCode {
  id: string
  code: string
  uses: number
  maxUses: number
  isDefault: boolean
  createdAt: string
  revokedAt: string | null
}

export interface ManagerProfile {
  id: string
  name: string
  email: string
  phone: string
  creci: string
  whatsappConnected: boolean
}

export type ManagerProfileInput = Pick<ManagerProfile, 'name' | 'email' | 'phone' | 'creci'>

export interface RouletteDay {
  id: string
  date: string
  brokerIds: string[]
  nextIndex: number
  distributedCount: number
  updatedAt: string
  /** "Roleta Ativa": desligada, a distribuição fica pausada sem perder a ordem dos corretores. */
  isActive: boolean
  /** Equipe (conta do gerente) dona da roleta; a API preenche com a equipe de quem cria. */
  managerId?: string | null
}

export interface MetaAdsSyncResult {
  at: string
  mode: string
  provider: string
  imported: number
  duplicated: number
  errors: number
  /** Falha ou aviso do ciclo (planilha sem acesso, aba ausente...); null quando correu tudo bem. */
  message?: string | null
}

export interface SheetTab {
  name: string
  active: boolean
}

export interface CampaignRegion {
  code: string
  region: string
}

export interface MetaAdsSettings {
  appId: string
  apiVersion: string
  syncIntervalMinutes: number
  lastSync: MetaAdsSyncResult | null
  mainTab: string
  extraTabs: SheetTab[]
  campaignRegions: CampaignRegion[]
  facebookPageConnected: boolean
  webhookCallbackUrl: string
  oauthRedirectPath: string
  verifyTokenName: string
  appSecretConfigured: boolean
  /** ID da planilha Google da equipe que recebe os leads do Meta Ads (trecho entre /d/ e /edit da URL). */
  sheetId: string | null
  /**
   * E-mail da service account do sistema (somente leitura): o gerente compartilha a planilha com ele. Null se a chave
   * não estiver instalada no servidor.
   */
  serviceAccountEmail: string | null
  /** Equipe (conta do gerente) desta planilha; null = só a configuração da empresa. */
  managerId?: string | null
}

export interface SheetTabCheck {
  name: string
  found: boolean
  headers: string[]
  missingColumns: string[]
}

/** Resultado do "Testar Conexão" (`POST /metaAdsSettings/test`). */
export interface MetaAdsConnectionTest {
  success: boolean
  message: string
  spreadsheetTitle: string | null
  tabs: SheetTabCheck[]
}

export interface OriginVariant {
  id: string
  name: string
  leadCount: number
  suggestedOriginId: string
}
