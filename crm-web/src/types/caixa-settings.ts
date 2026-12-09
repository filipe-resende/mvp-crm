/** Faixa do MCMV: renda máxima, teto do imóvel (pela avaliação), teto do financiamento, taxa anual (%) e prazo. */
export interface McmvBand {
  name: string
  maxIncome: number
  propertyCeiling: number
  maxFinancing: number | null
  annualRate: number
  maxTermMonths: number
}

/** Parâmetros Caixa (Gerente). Percentuais e taxas em %, ex.: 0.5 = 0,5% a.m. */
export interface CaixaSettings {
  pricePercent: number
  sacPercent: number
  sbpeAnnualRate: number
  sbpeMaxTermMonths: number
  constructionMonthlyRate: number
  postConstructionMonthlyRate: number
  defaultFinancedPercent: number
  maxIncomeCommitment: number
  mcmvBands: McmvBand[]
  updatedAt: string
}

export type CaixaSettingsInput = Omit<CaixaSettings, 'updatedAt'>
