import type {
  AmortizationSystem,
  FinancingProgram,
  InstallmentStart,
  Proposal,
  ProposalImageInput,
  ProposalInput,
  ProposalScenario,
  ProposalStatus,
  ProposalTable,
} from '@/types/proposal'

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

export interface SignalForm {
  value: string
  month: string
  annual: boolean
}

export interface ScenarioForm {
  /** Chave local para a lista do React. */
  key: string
  title: string
  highlight: string
  downPayment: string
  financing: string
  downPaymentDetail: string
  postKeyInstallment: string
  system: AmortizationSystem
  note: string
}

export interface ImageForm extends ProposalImageInput {
  key: string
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
  // Simulação
  program: FinancingProgram
  amortization: AmortizationSystem
  clientIncome: string
  appraisalValue: string
  financedPercent: string
  actValue: string
  deliveryForecast: string
  /** Sempre 3 cartões, como no modelo; sinal sem valor não é enviado. */
  signals: SignalForm[]
  installmentCount: string
  constructionMonths: string
  installmentStart: InstallmentStart
  installmentStartMonth: string
  scenarios: ScenarioForm[]
  images: ImageForm[]
  notes: string
}

export type MontadorFormErrors = Partial<Record<keyof MontadorFormValues, string>>

export const DEFAULT_NOTES =
  'Proposta sujeita à aprovação de crédito junto à Caixa Econômica Federal e disponibilidade da unidade no momento da reserva. Validade: 5 dias úteis.'

let localKey = 0
export function nextKey(prefix: string): string {
  localKey += 1
  return `${prefix}-${localKey}`
}

const emptySignals = (): SignalForm[] => [0, 1, 2].map(() => ({ value: '', month: '', annual: false }))

export function emptyMontadorForm(defaultFinancedPercent = 80): MontadorFormValues {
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
    program: 'mcmv',
    amortization: 'price',
    clientIncome: '',
    appraisalValue: '',
    financedPercent: String(defaultFinancedPercent),
    actValue: '',
    deliveryForecast: '',
    signals: emptySignals(),
    installmentCount: '84',
    constructionMonths: '0',
    installmentStart: 'auto',
    installmentStartMonth: '',
    scenarios: [],
    images: [],
    notes: DEFAULT_NOTES,
  }
}

const moneyOrEmpty = (value: number | null) => (value === null ? '' : moneyInputValue(value))

export function scenarioToForm(scenario: ProposalScenario): ScenarioForm {
  return {
    key: nextKey('cenario'),
    title: scenario.title,
    highlight: scenario.highlight ?? '',
    downPayment: moneyOrEmpty(scenario.downPayment),
    financing: moneyOrEmpty(scenario.financing),
    downPaymentDetail: scenario.downPaymentDetail ?? '',
    postKeyInstallment: moneyOrEmpty(scenario.postKeyInstallment),
    system: scenario.system,
    note: scenario.note ?? '',
  }
}

/** Preenche o montador com uma proposta existente (lápis de editar). Desconto = tabela − venda. */
export function proposalToForm(proposal: Proposal, defaultFinancedPercent = 80): MontadorFormValues {
  const listPrice = proposal.listPrice ?? proposal.salePrice
  const base = emptyMontadorForm(defaultFinancedPercent)
  const sim = proposal.simulation
  const signals = emptySignals().map((empty, index) => {
    const signal = sim?.signals[index]
    return signal ? { value: moneyInputValue(signal.value), month: signal.month ?? '', annual: signal.annual } : empty
  })
  return {
    ...base,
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
    ...(sim && {
      program: sim.program ?? base.program,
      amortization: sim.amortization ?? base.amortization,
      clientIncome: moneyOrEmpty(sim.clientIncome),
      appraisalValue: moneyOrEmpty(sim.appraisalValue),
      financedPercent: sim.financedPercent === null ? base.financedPercent : String(sim.financedPercent),
      actValue: moneyOrEmpty(sim.actValue),
      deliveryForecast: sim.deliveryForecast ?? '',
      signals,
      installmentCount: String(sim.installmentCount),
      constructionMonths: String(sim.constructionMonths),
      installmentStart: sim.installmentStart,
      installmentStartMonth: sim.installmentStartMonth ?? '',
    }),
    scenarios: proposal.scenarios.map(scenarioToForm),
    images: proposal.images.map((image) => ({ key: image.id, fileName: image.fileName, dataUrl: image.dataUrl })),
    notes: proposal.notes ?? '',
  }
}

/** Valor final de venda = tabela − desconto. */
export function finalPrice(values: Pick<MontadorFormValues, 'listPrice' | 'discount'>): number {
  return parseMoney(values.listPrice) - parseMoney(values.discount)
}

/** Número inteiro de um campo numérico (vazio → 0). */
export function parseInteger(value: string): number {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : 0
}

/** "80,5" → 80.5 */
export function parsePercent(value: string): number {
  const parsed = Number(value.replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : 0
}

export function validateMontadorForm(values: MontadorFormValues, simulationErrors: string[]): MontadorFormErrors {
  const listPrice = parseMoney(values.listPrice)
  const discount = parseMoney(values.discount)
  const count = parseInteger(values.installmentCount)
  const percent = parsePercent(values.financedPercent)
  const signalsIncomplete = values.signals.some((signal) => parseMoney(signal.value) > 0 && !signal.month)
  const errors: MontadorFormErrors = {
    clientName: values.leadId || values.clientName.trim() ? undefined : 'Informe o nome do cliente.',
    brokerId: values.brokerId ? undefined : 'Escolha o corretor responsável.',
    developmentName: values.developmentName.trim() ? undefined : 'Informe o empreendimento.',
    unit: values.unit.trim() ? undefined : 'Informe a unidade.',
    listPrice: listPrice > 0 ? undefined : 'Informe o valor de tabela.',
    discount: discount < listPrice || listPrice === 0 ? undefined : 'O desconto deve ser menor que o valor de tabela.',
    clientIncome:
      values.table !== 'caixa' || parseMoney(values.clientIncome) > 0 ? undefined : 'Informe a renda do cliente.',
    appraisalValue:
      values.table !== 'caixa' || parseMoney(values.appraisalValue) > 0 ? undefined : 'Informe o valor de avaliação.',
    financedPercent:
      values.table === 'caixa' || (percent >= 0 && percent <= 100) ? undefined : 'Informe um percentual de 0 a 100%.',
    signals: signalsIncomplete ? 'Informe o mês/ano de cada sinal com valor.' : undefined,
    actValue: simulationErrors[0],
    installmentCount: count >= 1 && count <= 84 ? undefined : 'O prazo deve ser de 1 a 84 meses.',
    constructionMonths:
      parseInteger(values.constructionMonths) >= 0 && parseInteger(values.constructionMonths) <= count
        ? undefined
        : 'Os meses de obra não podem passar do prazo.',
    installmentStartMonth:
      values.installmentStart !== 'personalizada' || values.installmentStartMonth
        ? undefined
        : 'Escolha o mês de início.',
    scenarios: values.scenarios.some((scenario) => !scenario.title.trim())
      ? 'Todo cenário precisa de um título.'
      : undefined,
  }
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message)) as MontadorFormErrors
}

function optionalText(value: string): string | null {
  return value.trim() || null
}

const optionalMoney = (value: string) => (value.trim() ? parseMoney(value) : null)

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
  const isCaixa = values.table === 'caixa'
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
    itbiBonus: isCaixa && values.itbiBonus,
    notes: optionalText(values.notes),
    simulation: {
      program: isCaixa ? values.program : null,
      amortization: isCaixa ? values.amortization : null,
      clientIncome: isCaixa ? optionalMoney(values.clientIncome) : null,
      appraisalValue: isCaixa ? optionalMoney(values.appraisalValue) : null,
      financedPercent: isCaixa ? null : parsePercent(values.financedPercent),
      actValue: parseMoney(values.actValue),
      deliveryForecast: values.deliveryForecast || null,
      signals: values.signals
        .filter((signal) => parseMoney(signal.value) > 0)
        .map((signal) => ({ value: parseMoney(signal.value), month: signal.month, annual: signal.annual })),
      installmentCount: parseInteger(values.installmentCount),
      constructionMonths: parseInteger(values.constructionMonths),
      installmentStart: values.installmentStart,
      installmentStartMonth: values.installmentStart === 'personalizada' ? values.installmentStartMonth : null,
    },
    scenarios: values.scenarios.map((scenario) => ({
      title: scenario.title.trim(),
      highlight: optionalText(scenario.highlight),
      downPayment: optionalMoney(scenario.downPayment),
      financing: optionalMoney(scenario.financing),
      downPaymentDetail: optionalText(scenario.downPaymentDetail),
      postKeyInstallment: optionalMoney(scenario.postKeyInstallment),
      system: scenario.system,
      note: optionalText(scenario.note),
    })),
    images: values.images.map(({ fileName, dataUrl }) => ({ fileName, dataUrl })),
  }
}
