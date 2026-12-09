import type { CaixaSettings, McmvBand } from '@/types/caixa-settings'
import type { AmortizationSystem, FinancingProgram, InstallmentStart, ProposalTable } from '@/types/proposal'

// Cálculos do montador de propostas (funções puras, sem React). Taxas e percentuais vêm dos Parâmetros Caixa.
//
// Regras (modelo corretores/montador_de_propostas_...):
// - Caixa: financiamento = % da avaliação (80% Price ou 90% SAC), limitado ao teto da faixa do MCMV e ao valor
//   de venda. Direta/Especial: financiamento = % do valor de venda pago na entrega das chaves.
// - Entrada total = valor de venda − financiamento. Saldo a diluir = entrada − ato − sinais.
// - Parcelas da entrada: parcela fixa equivalente com correção de X% a.m. durante a obra e Y% a.m. depois
//   (Caixa e Direta). Especial sem correção: saldo ÷ prazo.
// - Pós-chave (Caixa): Price e 1ª parcela SAC sobre o financiamento, com a taxa anual efetiva da faixa (ou do
//   SBPE) convertida para mensal e o prazo máximo.

export interface SimulationInput {
  table: ProposalTable
  salePrice: number
  program: FinancingProgram
  amortization: AmortizationSystem
  clientIncome: number
  appraisalValue: number
  financedPercent: number
  actValue: number
  signals: { value: number; month: string }[]
  installmentCount: number
  constructionMonths: number
  installmentStart: InstallmentStart
  installmentStartMonth: string
  deliveryForecast: string
  /** Mês do contrato ("aaaa-mm"): criação da proposta ou mês atual. */
  contractMonth: string
}

export interface CaixaFraming {
  /** "Financiamento Caixa — MCMV Faixa 4 (Classe Média)" */
  label: string
  eligible: boolean
  /** Por que não enquadrou (renda acima das faixas, avaliação acima do teto...). */
  reason: string | null
  band: McmvBand | null
  annualRate: number
  monthlyRate: number
  maxTermMonths: number
  propertyCeiling: number | null
}

export interface SimulationResult {
  /** % aplicado: da avaliação (Caixa) ou do valor de venda (Direta/Especial). */
  financingPercent: number
  /** Base do percentual: avaliação (ou venda, se a avaliação não foi informada) / valor de venda. */
  financingBase: number
  /** Caixa: financiamento pela % da avaliação no Price e no SAC (cartões da regra de amortização). */
  priceFinancing: number
  sacFinancing: number
  financingByPercent: number
  financingCap: number | null
  capApplied: boolean
  financing: number
  downPayment: number
  signalsTotal: number
  balanceToDilute: number
  installment: number
  installmentFlat: number
  constructionRate: number
  postConstructionRate: number
  hasCorrection: boolean
  lastSignalMonth: string | null
  installmentStartMonth: string | null
  /** Parcelas que caem antes da previsão de entrega (sugestão para "Meses de Obra"). */
  suggestedConstructionMonths: number | null
  framing: CaixaFraming | null
  postKeyPrice: number
  postKeySacFirst: number
  postKeyInstallment: number
  /** Parcela pós-chave ÷ renda, em %. */
  incomeCommitment: number | null
  errors: string[]
}

const round2 = (value: number) => Math.round(value * 100) / 100

export function monthlyFromAnnual(annualPercent: number): number {
  return Math.pow(1 + annualPercent / 100, 1 / 12) - 1
}

/** Parcela fixa da Tabela Price. */
export function pricePayment(principal: number, monthlyRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0
  if (monthlyRate === 0) return principal / months
  return (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months))
}

/** 1ª parcela do SAC: amortização constante + juros sobre o saldo inteiro. */
export function sacFirstPayment(principal: number, monthlyRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0
  return principal / months + principal * monthlyRate
}

/**
 * Parcela fixa equivalente com taxas diferentes por período: as `constructionMonths` primeiras parcelas são
 * descontadas à taxa de obra e as demais à taxa pós-obra (valor presente das parcelas = saldo).
 */
export function correctedInstallment(balance: number, count: number, constructionMonths: number,
  constructionRate: number, postRate: number): number {
  if (balance <= 0 || count <= 0) return 0
  let discount = 1
  let factor = 0
  for (let month = 1; month <= count; month++) {
    discount /= 1 + (month <= constructionMonths ? constructionRate : postRate)
    factor += discount
  }
  return balance / factor
}

// ---------- Meses "aaaa-mm" ----------

export function addMonths(month: string, amount: number): string {
  const [year, monthIndex] = month.split('-').map(Number)
  const total = year * 12 + (monthIndex - 1) + amount
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  return (ty - fy) * 12 + (tm - fm)
}

const MONTH_NAMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro',
  'Outubro', 'Novembro', 'Dezembro']

/** "2027-02" → "Fevereiro/2027" */
export function monthLabel(month: string | null): string {
  if (!month) return '—'
  const [year, index] = month.split('-').map(Number)
  return `${MONTH_NAMES[index - 1]}/${year}`
}

export function currentMonth(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

const isMonth = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value)

// ---------- Enquadramento ----------

export function frameCaixa(settings: CaixaSettings, program: FinancingProgram, income: number,
  appraisal: number): CaixaFraming {
  const sbpe = (reason: string | null, eligible: boolean): CaixaFraming => ({
    label: 'Financiamento Caixa — SBPE',
    eligible,
    reason,
    band: null,
    annualRate: settings.sbpeAnnualRate,
    monthlyRate: monthlyFromAnnual(settings.sbpeAnnualRate),
    maxTermMonths: settings.sbpeMaxTermMonths,
    propertyCeiling: null,
  })
  if (program === 'sbpe') return sbpe(null, true)

  const bands = [...settings.mcmvBands].sort((a, b) => a.maxIncome - b.maxIncome)
  const fallback = (reason: string) => ({ ...sbpe(reason, false), label: 'MCMV — não enquadrado' })
  if (income <= 0) return fallback('Informe a renda do cliente para enquadrar no MCMV.')
  const band = bands.find((item) => income <= item.maxIncome)
  if (!band) return fallback('Renda acima da última faixa do MCMV: simule pelo SBPE.')
  if (appraisal > band.propertyCeiling) {
    return fallback(`Avaliação acima do teto da ${band.name} (${formatPlain(band.propertyCeiling)}): simule pelo SBPE.`)
  }
  return {
    label: `Financiamento Caixa — ${band.name}`,
    eligible: true,
    reason: null,
    band,
    annualRate: band.annualRate,
    monthlyRate: monthlyFromAnnual(band.annualRate),
    maxTermMonths: band.maxTermMonths,
    propertyCeiling: band.propertyCeiling,
  }
}

const plain = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const formatPlain = (value: number) => plain.format(value)

// ---------- Simulação ----------

export function simulate(input: SimulationInput, settings: CaixaSettings): SimulationResult {
  const errors: string[] = []
  const isCaixa = input.table === 'caixa'
  const sale = Math.max(input.salePrice, 0)

  let framing: CaixaFraming | null = null
  let financingPercent: number
  let financingBase: number
  let financingCap: number | null = null
  let priceFinancing = 0
  let sacFinancing = 0

  if (isCaixa) {
    financingBase = input.appraisalValue > 0 ? input.appraisalValue : sale
    framing = frameCaixa(settings, input.program, input.clientIncome, financingBase)
    priceFinancing = round2((financingBase * settings.pricePercent) / 100)
    sacFinancing = round2((financingBase * settings.sacPercent) / 100)
    financingPercent = input.amortization === 'price' ? settings.pricePercent : settings.sacPercent
    financingCap = framing.eligible ? (framing.band?.maxFinancing ?? null) : null
  } else {
    financingBase = sale
    financingPercent = Math.min(Math.max(input.financedPercent, 0), 100)
  }

  const financingByPercent = round2((financingBase * financingPercent) / 100)
  const capApplied = financingCap !== null && financingByPercent > financingCap
  const financing = Math.min(capApplied ? financingCap! : financingByPercent, sale)
  const downPayment = round2(sale - financing)

  const validSignals = input.signals.filter((signal) => signal.value > 0)
  const signalsTotal = round2(validSignals.reduce((sum, signal) => sum + signal.value, 0))
  const balanceToDilute = round2(downPayment - input.actValue - signalsTotal)
  if (balanceToDilute < 0) errors.push('Ato + sinais ultrapassam a entrada total: reduza os valores.')

  const count = Math.min(Math.max(Math.trunc(input.installmentCount), 1), 84)
  const constructionMonths = Math.min(Math.max(Math.trunc(input.constructionMonths), 0), count)
  const hasCorrection = input.table !== 'especial'
  const constructionRate = hasCorrection ? settings.constructionMonthlyRate : 0
  const postConstructionRate = hasCorrection ? settings.postConstructionMonthlyRate : 0
  const balance = Math.max(balanceToDilute, 0)
  const installment = round2(correctedInstallment(balance, count, constructionMonths, constructionRate / 100,
    postConstructionRate / 100))
  const installmentFlat = round2(balance / count)

  const signalMonths = validSignals.map((signal) => signal.month).filter(isMonth).sort()
  const lastSignalMonth = signalMonths.at(-1) ?? null
  const contractNext = addMonths(input.contractMonth, 1)
  const installmentStartMonth =
    input.installmentStart === 'personalizada'
      ? isMonth(input.installmentStartMonth) ? input.installmentStartMonth : null
      : input.installmentStart === 'auto' && lastSignalMonth
        ? addMonths(lastSignalMonth, 1)
        : contractNext

  const suggestedConstructionMonths =
    installmentStartMonth && isMonth(input.deliveryForecast)
      ? Math.min(Math.max(monthsBetween(installmentStartMonth, input.deliveryForecast), 0), count)
      : null

  let postKeyPrice = 0
  let postKeySacFirst = 0
  if (framing) {
    postKeyPrice = round2(pricePayment(financing, framing.monthlyRate, framing.maxTermMonths))
    postKeySacFirst = round2(sacFirstPayment(financing, framing.monthlyRate, framing.maxTermMonths))
  }
  const postKeyInstallment = input.amortization === 'price' ? postKeyPrice : postKeySacFirst
  const incomeCommitment =
    isCaixa && input.clientIncome > 0 && postKeyInstallment > 0 ? (postKeyInstallment / input.clientIncome) * 100 : null

  return {
    financingPercent,
    financingBase,
    priceFinancing,
    sacFinancing,
    financingByPercent,
    financingCap,
    capApplied,
    financing,
    downPayment,
    signalsTotal,
    balanceToDilute,
    installment,
    installmentFlat,
    constructionRate,
    postConstructionRate,
    hasCorrection,
    lastSignalMonth,
    installmentStartMonth,
    suggestedConstructionMonths,
    framing,
    postKeyPrice,
    postKeySacFirst,
    postKeyInstallment,
    incomeCommitment,
    errors,
  }
}

// ---------- Textos dos cenários ----------

const compactFormatter = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** R$ 10.000 → "R$ 10k"; valores quebrados ficam completos ("R$ 1.790,13"). */
export function compactMoney(value: number): string {
  return value >= 1000 && value % 1000 === 0 ? `R$ ${value / 1000}k` : `R$ ${compactFormatter.format(value)}`
}

/** "Ato R$ 10k + 3x R$ 7k + 84x R$ 1.790,13" */
export function downPaymentDetail(actValue: number, signals: number[], count: number, installment: number,
  hasCorrection: boolean): string {
  const parts: string[] = []
  if (actValue > 0) parts.push(`Ato ${compactMoney(actValue)}`)
  const valid = signals.filter((value) => value > 0)
  if (valid.length > 0) {
    parts.push(valid.every((value) => value === valid[0])
      ? `${valid.length}x ${compactMoney(valid[0])}`
      : valid.map(compactMoney).join(' + '))
  }
  if (installment > 0) parts.push(`${count}x ${compactMoney(installment)}${hasCorrection ? '' : ' fixas'}`)
  return parts.join(' + ')
}

export function scenarioTitle(table: ProposalTable, amortization: AmortizationSystem, percent: number,
  count: number): string {
  if (table === 'caixa') return `Caixa ${percent}% ${amortization === 'price' ? 'Price' : 'SAC'} + Entrada ${count}x`
  if (table === 'direta') return `Direta Construtora + Entrada ${count}x`
  return `Especial Sem Correção + Entrada ${count}x`
}

/** Previsão de entrega do lançamento em texto ("Dezembro de 2027", "12/2027") → "2027-12"; senão null. */
export function parseDeliveryForecast(text: string | null): string | null {
  if (!text) return null
  const normalized = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const numeric = normalized.match(/(\d{1,2})\s*\/\s*(\d{4})/)
  if (numeric) return `${numeric[2]}-${numeric[1].padStart(2, '0')}`
  const year = normalized.match(/\d{4}/)?.[0]
  const index = MONTH_NAMES.findIndex((name) =>
    normalized.includes(name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()))
  return year && index >= 0 ? `${year}-${String(index + 1).padStart(2, '0')}` : null
}
