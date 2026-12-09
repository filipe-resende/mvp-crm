import type { CampaignRegion } from '@/types/settings'

const REGION_SEPARATOR = /\s*(?:→|->|=>|=|;|\t)\s*/

/** Interpreta "c:52643034345239 → Pampulha" (também aceita ->, =>, = ou ;). */
export function parseCampaignRegion(input: string): CampaignRegion | null {
  const [code, ...rest] = input.trim().split(REGION_SEPARATOR)
  const region = rest.join(' ').trim()
  if (!code?.trim() || !region) return null
  return { code: code.trim(), region }
}

export function normalizeTabName(input: string): string {
  return input.trim().replace(/\s+/g, ' ')
}

const SHEET_ID_PATTERN = /^[A-Za-z0-9_-]{20,100}$/
const SHEET_URL_PATTERN = /\/spreadsheets\/d\/([A-Za-z0-9_-]+)/

/**
 * ID da planilha a partir do que o gerente colou: o próprio ID ou a URL inteira
 * (`https://docs.google.com/spreadsheets/d/<ID>/edit...`). Devolve null se não parecer um ID do Google.
 */
export function parseSheetId(input: string): string | null {
  const trimmed = input.trim()
  const fromUrl = SHEET_URL_PATTERN.exec(trimmed)?.[1]
  const candidate = fromUrl ?? trimmed
  return SHEET_ID_PATTERN.test(candidate) ? candidate : null
}

const syncDateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/** "07/12/2026, 10:15:01" (horário de Brasília), como no modelo "Sincronizar Planilha Google". */
export function formatSyncDateTime(isoDate: string): string {
  return syncDateTimeFormatter.format(new Date(isoDate))
}
