export type AccountRole = 'corretor' | 'gerente' | 'diretor' | 'superadmin'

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
}

export interface MetaAdsSyncResult {
  at: string
  mode: string
  provider: string
  imported: number
  duplicated: number
  errors: number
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
}

export interface OriginVariant {
  id: string
  name: string
  leadCount: number
  suggestedOriginId: string
}
