export type LeadImportSource = 'planilha' | 'texto' | 'meta-ads'

export type LeadImportStatus = 'pendente' | 'processando' | 'concluido' | 'erro'

export interface LeadImportSummary {
  created: number
  duplicated: number
  invalid: number
}

export type ImportLogLevel = 'info' | 'sucesso' | 'aviso' | 'erro'

/** Uma linha do registro do processamento (o console da sincronização). */
export interface ImportLogEntry {
  level: ImportLogLevel
  text: string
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
  /** O que o processamento fez, passo a passo (abas lidas e puladas, colunas, linhas com erro, totais). */
  log?: ImportLogEntry[]
}
