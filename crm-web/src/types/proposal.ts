/** Tabela de pagamento: Banco Caixa, Direta Construtora ou Especial sem correção. */
export type ProposalTable = 'caixa' | 'direta' | 'especial'

export type ProposalStatus = 'rascunho' | 'enviada' | 'aceita' | 'recusada'

export type FinancingProgram = 'mcmv' | 'sbpe'

/** Sistema de amortização: 80% Price (parcelas fixas) ou 90% SAC (decrescentes). */
export type AmortizationSystem = 'price' | 'sac'

/** Início do parcelamento: 30 dias após o último sinal, mês seguinte ao contrato ou mês escolhido. */
export type InstallmentStart = 'auto' | 'contrato' | 'personalizada'

export interface ProposalSignal {
  value: number
  /** "aaaa-mm" */
  month: string | null
  /** Marcado como "Anual / Intermediária". */
  annual: boolean
}

/** Entradas da simulação (os valores calculados são refeitos no front com os Parâmetros Caixa). */
export interface ProposalSimulation {
  /** Caixa: MCMV ou SBPE. */
  program: FinancingProgram | null
  amortization: AmortizationSystem | null
  /** Uso interno (Caixa): não aparece no documento do cliente. */
  clientIncome: number | null
  /** Uso interno (Caixa): valor de avaliação do imóvel. */
  appraisalValue: number | null
  /** Direta/Especial: % do valor de venda pago na entrega das chaves. */
  financedPercent: number | null
  actValue: number
  deliveryForecast: string | null
  signals: ProposalSignal[]
  installmentCount: number
  constructionMonths: number
  installmentStart: InstallmentStart
  installmentStartMonth: string | null
}

export interface ProposalScenario {
  title: string
  highlight: string | null
  downPayment: number | null
  financing: number | null
  downPaymentDetail: string | null
  postKeyInstallment: number | null
  system: AmortizationSystem
  note: string | null
}

export interface ProposalImage {
  id: string
  fileName: string
  /** data:image/...;base64,... */
  dataUrl: string
}

export interface ProposalImageInput {
  fileName: string
  dataUrl: string
}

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
  /** Nula nas propostas criadas antes do montador completo. */
  simulation: ProposalSimulation | null
  scenarios: ProposalScenario[]
  imageCount: number
  /** Só vem preenchida no detalhe (GET /proposals/{id}); na listagem vem vazia. */
  images: ProposalImage[]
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
  simulation: ProposalSimulation
  scenarios: ProposalScenario[]
  /** Substitui todas as imagens da proposta. */
  images: ProposalImageInput[]
}
