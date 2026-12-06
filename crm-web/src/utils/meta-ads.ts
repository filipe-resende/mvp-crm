import type { CampaignRegion } from '../types/settings'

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
