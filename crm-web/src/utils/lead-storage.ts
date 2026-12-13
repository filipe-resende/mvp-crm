import {
  BUDGET_OPTIONS,
  PAYMENT_OPTIONS,
  PURPOSE_OPTIONS,
  TEMPERATURE_OPTIONS,
  TIMEFRAME_OPTIONS,
} from '@/components/lead/lead-form'
import type { Lead, Temperature } from '@/types/pipeline'
import { toCsv } from '@/utils/download'
import { brokerDisplayName } from '@/utils/proposal'

/** Leads visíveis em cada bloco do Armazenamento antes de "Ver mais", e quantos cada clique acrescenta. */
export const LEADS_STEP = 5

/** Orçamento não informado aparece como no modelo. */
export const NO_BUDGET_LABEL = 'A Combinar'

export const EMPTY_CELL = '—'

/** Valor do filtro de corretor para os leads ainda sem corretor (pool da roleta). */
export const NO_BROKER = 'sem-corretor'

/** Filtro "Planilha": leads que não vieram de nenhuma planilha lida hoje (à mão, por arquivo ou de planilha removida). */
export const NO_SHEET = 'sem-planilha'

export interface StorageFilters {
  search: string
  stageId: string
  temperature: Temperature | ''
  awareness: string
  originId: string
  typologyId: string
  region: string
  brokerId: string
  /** Id da planilha de origem, `NO_SHEET` ou vazio (todas). */
  sheetId: string
}

export const EMPTY_FILTERS: StorageFilters = {
  search: '',
  stageId: '',
  temperature: '',
  awareness: '',
  originId: '',
  typologyId: '',
  region: '',
  brokerId: '',
  sheetId: '',
}

/** Nomes já resolvidos dos cadastros, para a tabela, a busca e o CSV. */
export interface StorageLookups {
  stageNames: Map<string, string>
  originNames: Map<string, string>
  typologyNames: Map<string, string>
  brokerNames: Map<string, string>
  incomeRangeLabels: Map<string, string>
  /** Páginas de origem (campanhas); só a ficha do lead usa. */
  sourcePageNames?: Map<string, string>
}

function labelMap(options: { value: string; label: string }[]): Map<string, string> {
  return new Map(options.map((option) => [option.value, option.label]))
}

const TEMPERATURE_LABEL = labelMap(TEMPERATURE_OPTIONS)
const BUDGET_LABEL = labelMap(BUDGET_OPTIONS)
const PURPOSE_LABEL = labelMap(PURPOSE_OPTIONS)
const TIMEFRAME_LABEL = labelMap(TIMEFRAME_OPTIONS)
const PAYMENT_LABEL = labelMap(PAYMENT_OPTIONS)

export function temperatureLabel(temperature: Temperature): string {
  return TEMPERATURE_LABEL.get(temperature) ?? temperature
}

export function budgetLabel(budgetRange: string | null | undefined): string {
  if (!budgetRange) return NO_BUDGET_LABEL
  return BUDGET_LABEL.get(budgetRange) ?? budgetRange
}

export function purposeLabel(value: string | null | undefined): string {
  return value ? (PURPOSE_LABEL.get(value) ?? value) : EMPTY_CELL
}

export function timeframeLabel(value: string | null | undefined): string {
  return value ? (TIMEFRAME_LABEL.get(value) ?? value) : EMPTY_CELL
}

export function paymentLabel(value: string | null | undefined): string {
  return value ? (PAYMENT_LABEL.get(value) ?? value) : EMPTY_CELL
}

export function brokerLabel(lookups: StorageLookups, brokerId: string | null): string {
  if (!brokerId) return 'Sem corretor'
  const name = lookups.brokerNames.get(brokerId)
  return name ? brokerDisplayName(name) : brokerId
}

/** Data de entrada do lead (dd/mm/aaaa), lida da string `-03:00` da API, sem depender do fuso do navegador. */
export function formatEntryDate(createdAt: string): string {
  const [year, month, day] = createdAt.slice(0, 10).split('-')
  return `${day}/${month}/${year}`
}

/** Cores do selo de etapa, como no `getEtapaBadge` do modelo. */
export function stageBadgeClass(stageId: string): string {
  if (stageId === 'lead-perdido' || stageId === 'nao-compareceu') {
    return 'bg-light-error-container text-light-on-error-container'
  }
  if (stageId === 'visita-agendada') return 'bg-success-container text-on-success-container'
  if (stageId === 'retorno' || stageId === 'follow-up') return 'bg-warning-container text-on-warning-container'
  return 'bg-light-surface-variant text-light-primary'
}

/** Cores do selo de temperatura, como no `getTempBadge` do modelo. */
export function temperatureBadgeClass(temperature: Temperature): string {
  if (temperature === 'quente') return 'bg-light-error-container text-light-on-error-container'
  if (temperature === 'morno') return 'bg-warning-container text-on-warning-container'
  return 'bg-light-surface-container text-light-on-surface-variant'
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
}

/**
 * Regiões existentes na base, sem repetir variações de caixa/acento. A região é texto livre no cadastro, por isso
 * as opções vêm dos próprios leads (o modelo tinha uma lista fixa).
 */
export function regionOptions(leads: Lead[]): string[] {
  const byKey = new Map<string, string>()
  for (const lead of leads) {
    const region = lead.region?.trim()
    if (region && !byKey.has(normalize(region))) byKey.set(normalize(region), region)
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

export function hasActiveFilter(filters: StorageFilters): boolean {
  return Object.values(filters).some((value) => value !== '')
}

/** Busca geral: nome, telefones (com ou sem máscara) e e-mail. */
function matchesSearch(lead: Lead, search: string): boolean {
  const term = normalize(search)
  if (!term) return true
  const digits = search.replace(/\D/g, '')
  if (normalize(lead.name).includes(term)) return true
  if (lead.email && lead.email.toLowerCase().includes(term)) return true
  if (digits) {
    return [lead.primaryPhone, lead.secondaryPhone].some(
      (phone) => phone && phone.replace(/\D/g, '').includes(digits),
    )
  }
  return false
}

/**
 * Aplica os filtros da tela. `sheetIds` são as planilhas lidas hoje: com `NO_SHEET`, ficam os leads sem planilha ou de
 * uma planilha fora dessa lista.
 */
export function filterLeads(leads: Lead[], filters: StorageFilters, sheetIds: ReadonlySet<string> = new Set()): Lead[] {
  const region = normalize(filters.region)
  return leads.filter(
    (lead) =>
      matchesSearch(lead, filters.search) &&
      (!filters.stageId || lead.stageId === filters.stageId) &&
      (!filters.temperature || lead.temperature === filters.temperature) &&
      (!filters.awareness || lead.awareness === filters.awareness) &&
      (!filters.originId || lead.originId === filters.originId) &&
      (!filters.typologyId || lead.typologyId === filters.typologyId) &&
      (!region || normalize(lead.region ?? '') === region) &&
      (!filters.brokerId ||
        (filters.brokerId === NO_BROKER ? lead.brokerId === null : lead.brokerId === filters.brokerId)) &&
      (!filters.sheetId ||
        (filters.sheetId === NO_SHEET
          ? !lead.sourceSheetId || !sheetIds.has(lead.sourceSheetId)
          : lead.sourceSheetId === filters.sheetId)),
  )
}

/** Mais recentes primeiro, como a planilha do modelo. */
export function sortByEntryDesc(leads: Lead[]): Lead[] {
  return [...leads].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** CSV com todas as colunas da planilha e os dados cadastrais completos dos leads filtrados. */
export function buildLeadsCsv(leads: Lead[], lookups: StorageLookups): string {
  return toCsv([
    [
      'Nome',
      'Telefone',
      'Telefone secundário',
      'E-mail',
      'Etapa',
      'Temperatura',
      'NC',
      'Orçamento',
      'Tipologia',
      'Região',
      'Origem',
      'Corretor',
      'Faixa de renda',
      'Entrada (valor)',
      'Finalidade',
      'Prazo',
      'Forma de pagamento',
      'Data de entrada',
      'Observações',
    ],
    ...leads.map((lead) => [
      lead.name,
      lead.primaryPhone,
      lead.secondaryPhone ?? '',
      lead.email ?? '',
      lookups.stageNames.get(lead.stageId) ?? lead.stageId,
      temperatureLabel(lead.temperature),
      lead.awareness,
      budgetLabel(lead.budgetRange),
      lead.typologyId ? (lookups.typologyNames.get(lead.typologyId) ?? lead.typologyId) : '',
      lead.region ?? '',
      lookups.originNames.get(lead.originId) ?? lead.originId,
      lead.brokerId ? brokerLabel(lookups, lead.brokerId) : '',
      lead.incomeRangeId ? (lookups.incomeRangeLabels.get(lead.incomeRangeId) ?? lead.incomeRangeId) : '',
      lead.downPayment ?? '',
      lead.purpose ? purposeLabel(lead.purpose) : '',
      lead.timeframe ? timeframeLabel(lead.timeframe) : '',
      lead.paymentMethod ? paymentLabel(lead.paymentMethod) : '',
      formatEntryDate(lead.createdAt),
      lead.notes ?? '',
    ]),
  ])
}
