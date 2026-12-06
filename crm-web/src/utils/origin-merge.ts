import type { Origin } from '../types/pipeline'
import type { OriginVariant } from '../types/settings'

export type OriginRowKind = 'variant' | 'official'

export interface OriginMappingRow {
  key: string
  kind: OriginRowKind
  sourceId: string
  name: string
  leadCount: number
  targetOriginId: string
}

/** Variantes legadas primeiro; depois as origens oficiais com leads, ordenadas por volume. */
export function buildOriginRows(
  variants: readonly OriginVariant[],
  origins: readonly Origin[],
): OriginMappingRow[] {
  const variantRows = [...variants]
    .sort((a, b) => b.leadCount - a.leadCount)
    .map<OriginMappingRow>((variant) => ({
      key: `variant:${variant.id}`,
      kind: 'variant',
      sourceId: variant.id,
      name: variant.name,
      leadCount: variant.leadCount,
      targetOriginId: variant.suggestedOriginId,
    }))
  const officialRows = origins
    .filter((origin) => origin.leadCount > 0)
    .sort((a, b) => b.leadCount - a.leadCount)
    .map<OriginMappingRow>((origin) => ({
      key: `official:${origin.id}`,
      kind: 'official',
      sourceId: origin.id,
      name: origin.name,
      leadCount: origin.leadCount,
      targetOriginId: origin.id,
    }))
  return [...variantRows, ...officialRows]
}

export function isPendingRow(row: OriginMappingRow): boolean {
  return row.kind === 'variant' || row.targetOriginId !== row.sourceId
}

export interface OriginMergeSummary {
  currentOrigins: number
  totalLeads: number
  pendingRows: number
  pendingLeads: number
}

export function summarizeRows(rows: readonly OriginMappingRow[]): OriginMergeSummary {
  const pending = rows.filter(isPendingRow)
  return {
    currentOrigins: rows.length,
    totalLeads: rows.reduce((total, row) => total + row.leadCount, 0),
    pendingRows: pending.length,
    pendingLeads: pending.reduce((total, row) => total + row.leadCount, 0),
  }
}

/** Calcula o novo leadCount de cada origem oficial afetada pela consolidação. */
export function planOriginCounts(
  origins: readonly Origin[],
  pendingRows: readonly OriginMappingRow[],
): Map<string, number> {
  const counts = new Map<string, number>()
  const current = (id: string) =>
    counts.get(id) ?? origins.find((origin) => origin.id === id)?.leadCount ?? 0
  for (const row of pendingRows) {
    if (row.kind === 'official') counts.set(row.sourceId, current(row.sourceId) - row.leadCount)
    counts.set(row.targetOriginId, current(row.targetOriginId) + row.leadCount)
  }
  return counts
}

export function appendPreviousOrigin(notes: string | null | undefined, originName: string): string {
  const entry = `Origem anterior: ${originName}`
  return notes?.trim() ? `${notes.trim()}\n${entry}` : entry
}
