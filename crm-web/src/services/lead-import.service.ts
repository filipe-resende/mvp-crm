import type { LeadImport, LeadImportSource } from '@/types/lead-import'
import { toSaoPauloIsoString } from '@/utils/format'
import { apiGet, apiPost, http } from './api'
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

/** Uma importação, com o status e o registro do processamento (acompanhamento da sincronização). */
export function fetchLeadImport(id: string): Promise<LeadImport> {
  return apiGet<LeadImport>(`/leadImports/${encodeURIComponent(id)}`)
}

function requestImport(
  source: LeadImportSource,
  details: Pick<LeadImport, 'fileName' | 'fileSize' | 'content'>,
  managerId?: string,
): Promise<LeadImport> {
  const body: Omit<LeadImport, 'id'> = {
    source,
    status: 'pendente',
    ...details,
    requestedBy: getSession()?.name ?? 'Usuário',
    requestedAt: toSaoPauloIsoString(new Date()),
    summary: null,
  }
  return apiPost<LeadImport>('/leadImports', managerId ? { ...body, managerId } : body)
}

/**
 * Envia o arquivo (multipart) e a API cria os leads na hora: todas as abas do .xlsx, com ou sem cabeçalho, ignorando
 * abas de vagas de emprego. Devolve a importação já concluída com o resumo. A conta agregadora sem `managerId` importa
 * sem equipe (Roleta Geral).
 */
export async function uploadLeadSpreadsheet(file: File, managerId?: string): Promise<LeadImport> {
  const form = new FormData()
  form.append('file', file)
  form.append('requestedBy', getSession()?.name ?? 'Usuário')
  if (managerId) form.append('managerId', managerId)
  const { data } = await http.post<LeadImport>('/leadImports/spreadsheet', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000,
  })
  return data
}

/** Texto colado: processado na hora (um lead por linha, ou nome numa linha e telefone na seguinte). */

export function submitLeadText(content: string, managerId?: string): Promise<LeadImport> {
  return requestImport('texto', { fileName: null, fileSize: null, content }, managerId)
}

/**
 * `managerId`: equipe da planilha. A conta agregadora (regional, diretor, superadmin) sem `managerId` sincroniza as
 * planilhas de todas as equipes; cada lead entra na equipe dona da planilha.
 */
export function requestMetaAdsSync(managerId?: string): Promise<LeadImport> {
  return requestImport('meta-ads', { fileName: null, fileSize: null, content: null }, managerId)
}
