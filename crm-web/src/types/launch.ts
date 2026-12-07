export type LaunchStatus = 'breve-lancamento' | 'em-construcao' | 'fase-final' | 'pronto-morar'

export type LaunchUnitStatus = 'disponivel' | 'reservada' | 'vendida'

/** Resumo do espelho de vendas: unidades por status. */
export interface LaunchUnitSummary {
  total: number
  available: number
  reserved: number
  sold: number
}

export interface Launch {
  id: string
  name: string
  status: LaunchStatus
  neighborhood: string
  city: string
  state: string
  address: string | null
  deliveryForecast: string | null
  priceFrom: number | null
  constructionProgress: number
  areaMin: number | null
  areaMax: number | null
  bedroomsMin: number | null
  bedroomsMax: number | null
  parkingMin: number | null
  parkingMax: number | null
  description: string | null
  coverImageUrl: string | null
  amenities: string[]
  differentials: string[]
  isFeatured: boolean
  units: LaunchUnitSummary
  createdAt: string
  updatedAt: string
}

/** Corpo do POST /launches e do PATCH /launches/{id} (o PATCH envia o formulário inteiro). */
export type LaunchInput = Omit<Launch, 'id' | 'units' | 'createdAt' | 'updatedAt'>

export interface LaunchUnit {
  id: string
  launchId: string
  code: string
  area: number | null
  price: number | null
  status: LaunchUnitStatus
}

export interface NewLaunchUnit {
  launchId: string
  code: string
  area: number | null
  price: number | null
}
