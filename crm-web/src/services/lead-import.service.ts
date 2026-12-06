import type { LeadImport, LeadImportSource } from '../types/lead-import'
import { toSaoPauloIsoString } from '../utils/format'
import { apiGet, apiPost } from './api'
import { getSession } from './session.service'

export const SPREADSHEET_EXTENSIONS = ['.xlsx', '.csv'] as const

export const MAX_SPREADSHEET_SIZE = 10 * 1024 * 1024

/** Retorna a mensagem de erro de validação do arquivo, ou null quando ele pode ser enviado. */
export function validateSpreadsheet(file: File): string | null {
  const name = file.name.toLowerCase()
  if (!SPREADSHEET_EXTENSIONS.some((extension) => name.endsWith(extension))) {
    return 'Formato não suportado. Envie um arquivo .xlsx ou .csv.'
  }
  if (file.size === 0) return 'O arquivo selecionado está vazio.'
  if (file.size > MAX_SPREADSHEET_SIZE) return 'O arquivo excede o limite de 10 MB.'
  return null
}

export async function fetchLeadImports(): Promise<LeadImport[]> {
  const imports = await apiGet<LeadImport[]>('/leadImports')
  return [...imports].sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
}

function requestImport(
  source: LeadImportSource,
  details: Pick<LeadImport, 'fileName' | 'fileSize' | 'content'>,
): Promise<LeadImport> {
  const body: Omit<LeadImport, 'id'> = {
    source,
    status: 'pendente',
    ...details,
    requestedBy: getSession()?.name ?? 'Usuário',
    requestedAt: toSaoPauloIsoString(new Date()),
    summary: null,
  }
  return apiPost<LeadImport>('/leadImports', body)
}

/**
 * Envia a planilha para processamento no backend.
 * Na API mock (json-server) apenas os metadados do arquivo são registrados;
 * o backend real receberá o arquivo via multipart/form-data.
 */
export function uploadLeadSpreadsheet(file: File): Promise<LeadImport> {
  return requestImport('planilha', { fileName: file.name, fileSize: file.size, content: null })
}

export function submitLeadText(content: string): Promise<LeadImport> {
  return requestImport('texto', { fileName: null, fileSize: null, content })
}

export function requestMetaAdsSync(): Promise<LeadImport> {
  return requestImport('meta-ads', { fileName: null, fileSize: null, content: null })
}
