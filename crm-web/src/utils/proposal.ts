import type { Proposal, ProposalInput, ProposalStatus, ProposalTable } from '@/types/proposal'

/** Rótulo do filtro (como no `<select>` do modelo). */
export const TABLE_LABEL: Record<ProposalTable, string> = {
  caixa: 'Banco Caixa',
  direta: 'Direta Construtora',
  especial: 'Especial sem correção',
}

/** Rótulo do cartão, em caixa alta (como no modelo: "BANCO CAIXA", "DIRETA CONSTRUTORA", "ESPECIAL"). */
export const TABLE_CARD_LABEL: Record<ProposalTable, string> = {
  caixa: 'BANCO CAIXA',
  direta: 'DIRETA CONSTRUTORA',
  especial: 'ESPECIAL',
}

export const TABLE_OPTIONS = Object.keys(TABLE_LABEL) as ProposalTable[]

export const STATUS_LABEL: Record<ProposalStatus, string> = {
  rascunho: 'rascunho',
  enviada: 'enviada',
  aceita: 'aceita',
  recusada: 'recusada',
}

export const STATUS_OPTIONS = Object.keys(STATUS_LABEL) as ProposalStatus[]

const moneyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** "R$ 700.000,00" (com centavos, como no modelo). */
export function formatMoney(value: number): string {
  return moneyFormatter.format(value)
}

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
})

/** "03 de dez. de 2026". */
export function formatProposalDate(isoDate: string): string {
  return dateFormatter.format(new Date(isoDate))
}

/** "Laura Muniz de Sousa (CRECI 61373)" → "Laura Muniz de Sousa" (o cartão mostra só o nome). */
export function brokerDisplayName(name: string): string {
  return name.replace(/\s*\(CRECI[^)]*\)\s*$/i, '').trim()
}

/** Desconto só aparece quando o valor de tabela é maior que o de venda. */
export function hasDiscount(proposal: Proposal): boolean {
  return proposal.listPrice !== null && proposal.listPrice > proposal.salePrice
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/** Linha da unidade no cartão, como no modelo: "BL 7 - 206 · 3 QUARTOS". */
export function unitLabel(proposal: Pick<Proposal, 'unit' | 'typology'>): string {
  return proposal.typology ? `${proposal.unit} · ${proposal.typology}` : proposal.unit
}

/** Texto do selo de bonificação do cartão. */
export const ITBI_BONUS_LABEL = 'ITBI + Registro bonificados'

/** Busca do modelo: cliente, empreendimento ou unidade (sem diferenciar acentos). */
export function matchesSearch(proposal: Proposal, query: string): boolean {
  const normalized = normalize(query.trim())
  if (!normalized) return true
  return [proposal.clientName, proposal.developmentName, unitLabel(proposal)].some((field) =>
    normalize(field).includes(normalized),
  )
}

// ---------- Montador (etapa 1: dados, valores, tabela e observações) ----------

/** Descrição dos cartões de seleção da tabela (modelo do montador). */
export const TABLE_SELECTOR: Record<ProposalTable, { title: string; description: string }> = {
  caixa: { title: '(a) Banco Caixa', description: 'MCMV / SBPE • 80% Price ou 90% SAC' },
  direta: { title: '(b) Direta Construtora', description: 'Financiamento direto com correção mensal' },
  especial: { title: '(c) Especial Sem Correção', description: 'Condição promocional com parcelas fixas' },
}

const plainMoneyFormatter = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Máscara de dinheiro por centavos, sem "R$" (como no modelo): "60000000" → "600.000,00". */
export function maskMoney(input: string): string {
  const digits = input.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  if (!digits) return ''
  return plainMoneyFormatter.format(Number(digits) / 100)
}

/** "600.000,00" → 600000; vazio → 0. */
export function parseMoney(value: string): number {
  const digits = value.replace(/\D/g, '')
  return digits ? Number(digits) / 100 : 0
}

export function moneyInputValue(value: number): string {
  return value > 0 ? plainMoneyFormatter.format(value) : ''
}

export interface MontadorFormValues {
  leadId: string
  clientName: string
  clientPhone: string
  brokerId: string
  developmentName: string
  unit: string
  typology: string
  parkingSpaces: string
  listPrice: string
  discount: string
  itbiBonus: boolean
  table: ProposalTable
  notes: string
}

export type MontadorFormErrors = Partial<Record<keyof MontadorFormValues, string>>

export const DEFAULT_NOTES =
  'Proposta sujeita à aprovação de crédito junto à Caixa Econômica Federal e disponibilidade da unidade no momento da reserva. Validade: 5 dias úteis.'

export function emptyMontadorForm(): MontadorFormValues {
  return {
    leadId: '',
    clientName: '',
    clientPhone: '',
    brokerId: '',
    developmentName: '',
    unit: '',
    typology: '',
    parkingSpaces: '',
    listPrice: '',
    discount: '',
    itbiBonus: true,
    table: 'caixa',
    notes: DEFAULT_NOTES,
  }
}

/** Preenche o montador com uma proposta existente (lápis de editar). Desconto = tabela − venda. */
export function proposalToForm(proposal: Proposal): MontadorFormValues {
  const listPrice = proposal.listPrice ?? proposal.salePrice
  return {
    leadId: proposal.leadId ?? '',
    clientName: proposal.clientName,
    clientPhone: proposal.clientPhone ?? '',
    brokerId: proposal.brokerId,
    developmentName: proposal.developmentName,
    unit: proposal.unit,
    typology: proposal.typology ?? '',
    parkingSpaces: proposal.parkingSpaces ?? '',
    listPrice: moneyInputValue(listPrice),
    discount: moneyInputValue(listPrice - proposal.salePrice),
    itbiBonus: proposal.itbiBonus,
    table: proposal.table,
    notes: proposal.notes ?? '',
  }
}

/** Valor final de venda = tabela − desconto. */
export function finalPrice(values: Pick<MontadorFormValues, 'listPrice' | 'discount'>): number {
  return parseMoney(values.listPrice) - parseMoney(values.discount)
}

export function validateMontadorForm(values: MontadorFormValues): MontadorFormErrors {
  const listPrice = parseMoney(values.listPrice)
  const discount = parseMoney(values.discount)
  const errors: MontadorFormErrors = {
    clientName: values.leadId || values.clientName.trim() ? undefined : 'Informe o nome do cliente.',
    brokerId: values.brokerId ? undefined : 'Escolha o corretor responsável.',
    developmentName: values.developmentName.trim() ? undefined : 'Informe o empreendimento.',
    unit: values.unit.trim() ? undefined : 'Informe a unidade.',
    listPrice: listPrice > 0 ? undefined : 'Informe o valor de tabela.',
    discount: discount < listPrice || listPrice === 0 ? undefined : 'O desconto deve ser menor que o valor de tabela.',
  }
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message)) as MontadorFormErrors
}

function optionalText(value: string): string | null {
  return value.trim() || null
}

/**
 * Converte o formulário (já validado) no corpo da API. Se o empreendimento digitado for o nome de um lançamento
 * cadastrado, envia o `launchId`; com lead vinculado, nome e telefone vêm do lead (não são enviados).
 */
export function buildProposalInput(
  values: MontadorFormValues,
  status: ProposalStatus,
  launches: { id: string; name: string }[],
): ProposalInput {
  const development = values.developmentName.trim()
  const launch = launches.find((item) => normalize(item.name) === normalize(development))
  const listPrice = parseMoney(values.listPrice)
  return {
    table: values.table,
    status,
    launchId: launch?.id ?? null,
    developmentName: launch ? null : development,
    unit: values.unit.trim(),
    typology: optionalText(values.typology),
    parkingSpaces: optionalText(values.parkingSpaces),
    leadId: values.leadId || null,
    clientName: values.leadId ? null : values.clientName.trim(),
    clientPhone: values.leadId ? null : optionalText(values.clientPhone),
    brokerId: values.brokerId,
    listPrice,
    salePrice: listPrice - parseMoney(values.discount),
    itbiBonus: values.table === 'caixa' && values.itbiBonus,
    notes: optionalText(values.notes),
  }
}
