import type { AccountRole } from './settings'

/** Indicadores consolidados por corretor (id = brokerId). */
export interface BrokerStats {
  id: string
  activeLeads: number
  hotLeads: number
  closings: number
}

export type TeamTab = 'equipe' | 'pendentes' | 'convites'

export interface NewMemberInput {
  name: string
  email: string
  password: string
  phone: string
  creci: string
  role: AccountRole
  /** Equipe do corretor, quando quem cadastra vê todas as equipes (vazio = nenhuma). */
  managerId?: string
}
