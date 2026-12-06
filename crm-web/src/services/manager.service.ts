import type { LeadHistoryEntry } from '../types/manager'
import { apiGet } from './api'

export function fetchLeadHistory(): Promise<LeadHistoryEntry[]> {
  return apiGet<LeadHistoryEntry[]>('/leadHistory')
}
