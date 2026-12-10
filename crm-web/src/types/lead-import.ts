export type LeadImportSource = 'planilha' | 'texto' | 'meta-ads'

export type LeadImportStatus = 'pendente' | 'processando' | 'concluido' | 'erro'

export interface LeadImportSummary {
  created: number
  duplicated: number
  invalid: number
}

/** Solicitação de importação. O processamento (leitura, normalização e anti-duplicidade) é feito no backend. */
export interface LeadImport {
  id: string
  source: LeadImportSource
  status: LeadImportStatus
  fileName: string | null
  fileSize: number | null
  content: string | null
  requestedBy: string
  requestedAt: string
  summary: LeadImportSummary | null
  /** Equipe que pediu (conta do gerente). */
  managerId?: string | null
  /** Corretor que pediu (texto do corretor: os leads ficam com ele). */
  brokerId?: string | null
}
