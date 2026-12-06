import type {
  Awareness,
  Lead,
  LeadPurpose,
  LeadTimeframe,
  NewLead,
  PaymentMethod,
  Temperature,
} from '../../types/pipeline'
import { toSaoPauloIsoString } from '../../utils/format'
import { isValidPhone, toPhoneDigits } from '../../utils/phone'

export type InitialStageId = 'encaminhar' | 'visita-agendada'

export interface LeadFormValues {
  name: string
  primaryPhone: string
  secondaryPhone: string
  email: string
  temperature: Temperature | ''
  awareness: Awareness | ''
  budgetRange: string
  downPayment: string
  incomeRangeId: string
  timeframe: LeadTimeframe | ''
  paymentMethod: PaymentMethod | ''
  purpose: LeadPurpose | ''
  originId: string
  typologyId: string
  region: string
  stageId: InitialStageId
  notes: string
}

export type LeadFormErrors = Partial<Record<keyof LeadFormValues, string>>

export interface SelectOption<T extends string = string> {
  value: T
  label: string
}

export const EMPTY_LEAD_FORM: LeadFormValues = {
  name: '',
  primaryPhone: '',
  secondaryPhone: '',
  email: '',
  temperature: '',
  awareness: '',
  budgetRange: '',
  downPayment: '',
  incomeRangeId: '',
  timeframe: '',
  paymentMethod: '',
  purpose: '',
  originId: '',
  typologyId: '',
  region: '',
  stageId: 'encaminhar',
  notes: '',
}

export const TEMPERATURE_OPTIONS: SelectOption<Temperature>[] = [
  { value: 'quente', label: 'Quente' },
  { value: 'morno', label: 'Morno' },
  { value: 'frio', label: 'Frio' },
]

export const AWARENESS_OPTIONS: SelectOption<Awareness>[] = [
  { value: 'NC0', label: 'NC0' },
  { value: 'NC1', label: 'NC1' },
  { value: 'NC2', label: 'NC2' },
  { value: 'NC3', label: 'NC3' },
]

export const BUDGET_OPTIONS: SelectOption[] = [
  { value: 'ate-300k', label: 'Até R$ 300 mil' },
  { value: '300k-500k', label: 'R$ 300 a 500 mil' },
  { value: '500k-700k', label: 'R$ 500 a 700 mil' },
  { value: '700k-900k', label: 'R$ 700 a 900 mil' },
  { value: '900k-1200k', label: 'R$ 900 mil a 1,2 mi' },
  { value: 'acima-1200k', label: 'Acima de R$ 1,2 mi' },
]

export const TIMEFRAME_OPTIONS: SelectOption<LeadTimeframe>[] = [
  { value: 'imediato', label: 'Imediato' },
  { value: 'curto', label: 'Curto' },
  { value: 'medio', label: 'Médio' },
  { value: 'longo', label: 'Longo' },
]

export const PAYMENT_OPTIONS: SelectOption<PaymentMethod>[] = [
  { value: 'tabela-direta', label: 'Tabela Direta' },
  { value: 'financiamento', label: 'Financiamento' },
  { value: 'investidor', label: 'Investidor' },
  { value: 'a-vista', label: 'À Vista' },
]

export const PURPOSE_OPTIONS: SelectOption<LeadPurpose>[] = [
  { value: 'moradia', label: 'Moradia' },
  { value: 'investimento', label: 'Investimento' },
]

export const INITIAL_STAGES: { id: InitialStageId; description: string }[] = [
  { id: 'encaminhar', description: 'Padrão para distribuição à equipe' },
  { id: 'visita-agendada', description: 'Abre agendamento no Stand' },
]

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Indexa os leads existentes pelos dígitos de todos os telefones para a checagem de duplicidade. */
export function indexLeadsByPhone(leads: Lead[]): Map<string, Lead> {
  const index = new Map<string, Lead>()
  for (const lead of leads) {
    for (const phone of [lead.primaryPhone, lead.secondaryPhone]) {
      const digits = phone ? toPhoneDigits(phone) : ''
      if (digits && !index.has(digits)) index.set(digits, lead)
    }
  }
  return index
}

export function findDuplicate(phone: string, index: Map<string, Lead>): Lead | undefined {
  return isValidPhone(phone) ? index.get(toPhoneDigits(phone)) : undefined
}

export function validateLeadForm(values: LeadFormValues): LeadFormErrors {
  const errors: LeadFormErrors = {}
  if (values.name.trim().split(/\s+/).filter(Boolean).length < 2) {
    errors.name = 'Informe o nome completo (nome e sobrenome).'
  }
  if (!isValidPhone(values.primaryPhone)) {
    errors.primaryPhone = 'Informe um telefone válido com DDD.'
  }
  if (values.secondaryPhone && !isValidPhone(values.secondaryPhone)) {
    errors.secondaryPhone = 'Telefone 2 inválido.'
  } else if (
    values.secondaryPhone &&
    toPhoneDigits(values.secondaryPhone) === toPhoneDigits(values.primaryPhone)
  ) {
    errors.secondaryPhone = 'O telefone 2 deve ser diferente do principal.'
  }
  if (values.email.trim() && !EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = 'Informe um e-mail válido.'
  }
  if (!values.originId) {
    errors.originId = 'Selecione a origem do lead.'
  }
  return errors
}

/** Formata o valor digitado como moeda brasileira, tratando os dígitos como centavos. */
export function formatCurrencyInput(value: string): string {
  const digits = value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 13)
  if (!digits) return ''
  const cents = Number(digits) / 100
  return cents.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

export function buildNewLead(values: LeadFormValues, now: Date): NewLead {
  return {
    stageId: values.stageId,
    name: values.name.trim().replace(/\s+/g, ' '),
    temperature: values.temperature || 'morno',
    awareness: values.awareness || 'NC0',
    typologyId: values.typologyId || null,
    primaryPhone: values.primaryPhone,
    secondaryPhone: emptyToNull(values.secondaryPhone),
    incomeRangeId: values.incomeRangeId || null,
    originId: values.originId,
    sourcePageId: null,
    referredBy: null,
    brokerId: null,
    createdAt: toSaoPauloIsoString(now),
    email: emptyToNull(values.email.toLowerCase()),
    region: emptyToNull(values.region),
    purpose: values.purpose || null,
    budgetRange: values.budgetRange || null,
    downPayment: emptyToNull(values.downPayment),
    timeframe: values.timeframe || null,
    paymentMethod: values.paymentMethod || null,
    notes: emptyToNull(values.notes),
  }
}
