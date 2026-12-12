export type Temperature = 'quente' | 'morno' | 'frio'

export type Awareness = 'NC0' | 'NC1' | 'NC2' | 'NC3'

export type StageTone =
  | 'inverse'
  | 'warning-container'
  | 'surface-variant'
  | 'warning'
  | 'primary-container'
  | 'accent'
  | 'success-container'
  | 'error-container'
  | 'success'
  | 'secondary'
  | 'secondary-container'
  | 'tertiary'
  | 'primary'
  | 'error'

export type IncomeTone = 'neutral' | 'primary' | 'warning' | 'accent'

export interface Stage {
  id: string
  order: number
  name: string
  total: number
  tone: StageTone
  allowsBulkForward: boolean
}

export interface Broker {
  id: string
  name: string
  shortName: string
  /** Equipe do corretor (conta do gerente; o gerente é da própria equipe). */
  managerId?: string | null
}

export interface Origin {
  id: string
  name: string
  leadCount: number
}

export interface SourcePage {
  id: string
  name: string
}

export interface IncomeRange {
  id: string
  label: string
  shortLabel: string
  tone: IncomeTone
  leadCount: number
}

export interface Typology {
  id: string
  name: string
}

export interface Lead {
  id: string
  stageId: string
  name: string
  temperature: Temperature
  awareness: Awareness
  typologyId: string | null
  primaryPhone: string
  secondaryPhone: string | null
  incomeRangeId: string | null
  originId: string
  sourcePageId: string | null
  referredBy: string | null
  brokerId: string | null
  createdAt: string
  email?: string | null
  region?: string | null
  purpose?: LeadPurpose | null
  budgetRange?: string | null
  downPayment?: string | null
  timeframe?: LeadTimeframe | null
  paymentMethod?: PaymentMethod | null
  notes?: string | null
  /** Quando o corretor atual recebeu o lead; sem agendamento em 6 dias, o lead volta para a fila. */
  assignedAt?: string | null
  /** Quando o lead voltou para a fila por falta de ação do corretor. */
  returnedToPoolAt?: string | null
  /** Id do lead na origem externa (ex.: Meta Ads). */
  externalId?: string | null
  /** Equipe dona do lead (conta do gerente). */
  managerId?: string | null
  /** Corretor que encaminhou o lead a outro corretor (aba "Encaminhados por mim"). */
  forwardedByBrokerId?: string | null
  /** Corretor a quem a roleta ofereceu o lead (ainda sem iniciar o atendimento; vence em 1 min). */
  offeredToBrokerId?: string | null
  offeredAt?: string | null
  /** Planilha do Meta Ads de onde o lead foi importado (ID no Google); null nos demais. */
  sourceSheetId?: string | null
}

export type LeadPurpose = 'moradia' | 'investimento'

export type LeadTimeframe = 'imediato' | 'curto' | 'medio' | 'longo'

export type PaymentMethod = 'tabela-direta' | 'financiamento' | 'investidor' | 'a-vista'

export type NewLead = Omit<Lead, 'id'>

export interface PipelineData {
  stages: Stage[]
  leads: Lead[]
  brokers: Broker[]
  origins: Origin[]
  sourcePages: SourcePage[]
  incomeRanges: IncomeRange[]
  typologies: Typology[]
}
