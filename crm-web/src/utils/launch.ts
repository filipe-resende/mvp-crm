import type { Launch, LaunchInput, LaunchStatus, LaunchUnit, LaunchUnitStatus, LaunchUnitSummary } from '@/types/launch'

export const LAUNCH_STATUS_LABEL: Record<LaunchStatus, string> = {
  'em-construcao': 'Em Construção',
  'breve-lancamento': 'Breve Lançamento',
  'fase-final': 'Fase Final',
  'pronto-morar': 'Pronto para Morar',
}

export const LAUNCH_STATUS_OPTIONS = Object.keys(LAUNCH_STATUS_LABEL) as LaunchStatus[]

export const UNIT_STATUS_LABEL: Record<LaunchUnitStatus, string> = {
  disponivel: 'Disponível',
  reservada: 'Reservada',
  vendida: 'Vendida',
}

export const UNIT_STATUS_OPTIONS = Object.keys(UNIT_STATUS_LABEL) as LaunchUnitStatus[]

const priceFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
})
const numberFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

/** "R$ 890.000" (sem centavos, como no modelo). */
export function formatPrice(value: number): string {
  return priceFormatter.format(value)
}

/** Faixa no formato do modelo: "78-145 m²", "2 a 4". Sem valores → "—". */
export function formatRange(min: number | null, max: number | null, separator: '-' | ' a ', suffix = ''): string {
  if (min === null && max === null) return '—'
  if (min === null || max === null || min === max) return `${numberFormatter.format((min ?? max) as number)}${suffix}`
  return `${numberFormatter.format(min)}${separator}${numberFormatter.format(max)}${suffix}`
}

export function formatLocation(launch: Pick<Launch, 'neighborhood' | 'city' | 'state'>): string {
  return `${launch.neighborhood}, ${launch.city} - ${launch.state}`
}

/** Percentual de unidades vendidas (0 a 100, inteiro). */
export function soldPercent(units: LaunchUnitSummary): number {
  return units.total === 0 ? 0 : Math.round((units.sold / units.total) * 100)
}

/** Texto usado pela busca: nome, bairro e cidade (como no placeholder do modelo). */
export function matchesSearch(launch: Launch, query: string): boolean {
  const normalized = normalize(query.trim())
  if (!normalized) return true
  return [launch.name, launch.neighborhood, launch.city, launch.state].some((field) =>
    normalize(field).includes(normalized),
  )
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

// ---------- Formulário (modal Novo/Editar Lançamento) ----------

/** Valores do formulário como texto, do jeito que os inputs trabalham. */
export interface LaunchFormValues {
  name: string
  status: LaunchStatus
  neighborhood: string
  city: string
  state: string
  deliveryForecast: string
  address: string
  priceFrom: string
  constructionProgress: string
  areaMin: string
  areaMax: string
  bedroomsMin: string
  bedroomsMax: string
  parkingMin: string
  parkingMax: string
  description: string
  coverImageUrl: string
  amenities: string
  differentials: string
  isFeatured: boolean
}

export type LaunchFormErrors = Partial<Record<keyof LaunchFormValues | 'area' | 'bedrooms' | 'parking', string>>

/** Valores iniciais do modelo `novo_lan_amento` (cidade São Paulo, progresso 20%...). */
export function emptyLaunchForm(): LaunchFormValues {
  return {
    name: '',
    status: 'em-construcao',
    neighborhood: '',
    city: 'São Paulo',
    state: 'SP',
    deliveryForecast: '',
    address: '',
    priceFrom: '',
    constructionProgress: '0',
    areaMin: '',
    areaMax: '',
    bedroomsMin: '',
    bedroomsMax: '',
    parkingMin: '',
    parkingMax: '',
    description: '',
    coverImageUrl: '',
    amenities: '',
    differentials: '',
    isFeatured: false,
  }
}

function text(value: number | null): string {
  return value === null ? '' : String(value)
}

export function launchToForm(launch: Launch): LaunchFormValues {
  return {
    name: launch.name,
    status: launch.status,
    neighborhood: launch.neighborhood,
    city: launch.city,
    state: launch.state,
    deliveryForecast: launch.deliveryForecast ?? '',
    address: launch.address ?? '',
    priceFrom: text(launch.priceFrom),
    constructionProgress: String(launch.constructionProgress),
    areaMin: text(launch.areaMin),
    areaMax: text(launch.areaMax),
    bedroomsMin: text(launch.bedroomsMin),
    bedroomsMax: text(launch.bedroomsMax),
    parkingMin: text(launch.parkingMin),
    parkingMax: text(launch.parkingMax),
    description: launch.description ?? '',
    coverImageUrl: launch.coverImageUrl ?? '',
    amenities: launch.amenities.join(', '),
    differentials: launch.differentials.join(', '),
    isFeatured: launch.isFeatured,
  }
}

function toNumber(value: string): number | null {
  const trimmed = value.trim().replace(',', '.')
  return trimmed === '' ? null : Number(trimmed)
}

function isInvalidNumber(value: string, allowDecimal: boolean): boolean {
  const parsed = toNumber(value)
  if (parsed === null) return false
  return !Number.isFinite(parsed) || parsed < 0 || (!allowDecimal && !Number.isInteger(parsed))
}

function rangeError(min: string, max: string, allowDecimal: boolean, label: string): string | undefined {
  if (isInvalidNumber(min, allowDecimal) || isInvalidNumber(max, allowDecimal)) {
    return `Informe ${label} ${allowDecimal ? 'positivos' : 'inteiros positivos'}.`
  }
  const lo = toNumber(min)
  const hi = toNumber(max)
  return lo !== null && hi !== null && lo > hi ? 'O mínimo não pode ser maior que o máximo.' : undefined
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function validateLaunchForm(values: LaunchFormValues): LaunchFormErrors {
  const progress = toNumber(values.constructionProgress)
  const errors: LaunchFormErrors = {
    name: values.name.trim() ? undefined : 'Informe o nome do empreendimento.',
    neighborhood: values.neighborhood.trim() ? undefined : 'Informe o bairro.',
    city: values.city.trim() ? undefined : 'Informe a cidade.',
    state: /^[A-Za-z]{2}$/.test(values.state.trim()) ? undefined : 'UF com 2 letras.',
    priceFrom: isInvalidNumber(values.priceFrom, true) ? 'Informe um preço válido.' : undefined,
    constructionProgress:
      progress === null || !Number.isInteger(progress) || progress < 0 || progress > 100
        ? 'De 0 a 100.'
        : undefined,
    area: rangeError(values.areaMin, values.areaMax, true, 'metragens'),
    bedrooms: rangeError(values.bedroomsMin, values.bedroomsMax, false, 'números'),
    parking: rangeError(values.parkingMin, values.parkingMax, false, 'números'),
    coverImageUrl:
      values.coverImageUrl.trim() && !isHttpUrl(values.coverImageUrl.trim())
        ? 'Informe uma URL começando com http:// ou https://.'
        : undefined,
  }
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message)) as LaunchFormErrors
}

/** "Piscina, Academia, , Rooftop" → ["Piscina", "Academia", "Rooftop"]. */
export function splitList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function optionalText(value: string): string | null {
  return value.trim() || null
}

/** Converte o formulário (já validado) no corpo da API. */
export function buildLaunchInput(values: LaunchFormValues): LaunchInput {
  return {
    name: values.name.trim(),
    status: values.status,
    neighborhood: values.neighborhood.trim(),
    city: values.city.trim(),
    state: values.state.trim().toUpperCase(),
    address: optionalText(values.address),
    deliveryForecast: optionalText(values.deliveryForecast),
    priceFrom: toNumber(values.priceFrom),
    constructionProgress: toNumber(values.constructionProgress) ?? 0,
    areaMin: toNumber(values.areaMin),
    areaMax: toNumber(values.areaMax),
    bedroomsMin: toNumber(values.bedroomsMin),
    bedroomsMax: toNumber(values.bedroomsMax),
    parkingMin: toNumber(values.parkingMin),
    parkingMax: toNumber(values.parkingMax),
    description: optionalText(values.description),
    coverImageUrl: optionalText(values.coverImageUrl),
    amenities: splitList(values.amenities),
    differentials: splitList(values.differentials),
    isFeatured: values.isFeatured,
  }
}

/** Valor de um input numérico → número; vazio → null. Usado no cadastro de unidades. */
export function parseOptionalNumber(value: string): number | null {
  return toNumber(value)
}

/** Recalcula o resumo do espelho a partir das unidades carregadas (após reservar, vender, incluir ou excluir). */
export function summarizeUnits(units: LaunchUnit[]): LaunchUnitSummary {
  return {
    total: units.length,
    available: units.filter((unit) => unit.status === 'disponivel').length,
    reserved: units.filter((unit) => unit.status === 'reservada').length,
    sold: units.filter((unit) => unit.status === 'vendida').length,
  }
}
