/** Tabela de pagamento: Banco Caixa, Direta Construtora ou Especial sem correção. */
export type ProposalTable = 'caixa' | 'direta' | 'especial'

export type ProposalStatus = 'rascunho' | 'enviada' | 'aceita' | 'recusada'

/**
 * Proposta com empreendimento e cliente já resolvidos pela API: com `launchId`, o nome vem do lançamento;
 * com `leadId`, nome e telefone vêm do lead.
 */
export interface Proposal {
  id: string
  table: ProposalTable
  status: ProposalStatus
  launchId: string | null
  developmentName: string
  /** Identificação da unidade (ex.: "Torre B — Apto 804"). */
  unit: string
  /** Tipologia / descrição (ex.: "3 Quartos com Suíte • 74,50 m²"). */
  typology: string | null
  parkingSpaces: string | null
  leadId: string | null
  clientName: string
  clientPhone: string | null
  brokerId: string
  listPrice: number | null
  salePrice: number
  /** ITBI + registro bonificados (só na tabela Caixa). */
  itbiBonus: boolean
  notes: string | null
  createdAt: string
  updatedAt: string
}

/** Corpo do POST /proposals e do PATCH /proposals/{id} (o montador envia o formulário inteiro). */
export interface ProposalInput {
  table: ProposalTable
  status: ProposalStatus
  launchId: string | null
  developmentName: string | null
  unit: string
  typology: string | null
  parkingSpaces: string | null
  leadId: string | null
  clientName: string | null
  clientPhone: string | null
  brokerId: string
  listPrice: number
  salePrice: number
  itbiBonus: boolean
  notes: string | null
}
