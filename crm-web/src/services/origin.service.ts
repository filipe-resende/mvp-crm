import type { Lead, Origin } from '../types/pipeline'
import type { OriginVariant } from '../types/settings'
import { appendPreviousOrigin, planOriginCounts, type OriginMappingRow } from '../utils/origin-merge'
import { apiDelete, apiGet, apiPatch } from './api'

export interface OriginMappingData {
  origins: Origin[]
  variants: OriginVariant[]
}

export async function fetchOriginMappingData(): Promise<OriginMappingData> {
  const [origins, variants] = await Promise.all([
    apiGet<Origin[]>('/origins'),
    apiGet<OriginVariant[]>('/originVariants'),
  ])
  return { origins, variants }
}

/**
 * Consolida as origens pendentes em lotes sequenciais, preservando a origem anterior nas observações.
 * Variantes legadas existem apenas como contagem na API mock e são removidas após a fusão.
 */
export async function mergeOrigins(
  origins: readonly Origin[],
  pendingRows: readonly OriginMappingRow[],
  onProgress: (done: number, total: number) => void,
): Promise<void> {
  const counts = planOriginCounts(origins, pendingRows)
  const total = pendingRows.length + counts.size
  let done = 0
  const step = () => onProgress(++done, total)

  for (const row of pendingRows) {
    if (row.kind === 'variant') {
      await apiDelete<OriginVariant>(`/originVariants/${row.sourceId}`)
    } else {
      const leads = await apiGet<Lead[]>(`/leads?originId=${encodeURIComponent(row.sourceId)}`)
      for (const lead of leads) {
        await apiPatch<Lead>(`/leads/${lead.id}`, {
          originId: row.targetOriginId,
          notes: appendPreviousOrigin(lead.notes, row.name),
        })
      }
    }
    step()
  }

  for (const [originId, leadCount] of counts) {
    await apiPatch<Origin>(`/origins/${originId}`, { leadCount: Math.max(0, leadCount) })
    step()
  }
}
