import type { DutyShift, Interaction, QueueItem, Sale } from '../types/performance'
import { apiGet, apiPatch, apiPost } from './api'

export interface PerformanceData {
  queue: QueueItem[]
  interactions: Interaction[]
  sales: Sale[]
  dutySchedule: DutyShift[]
}

export async function fetchPerformanceData(): Promise<PerformanceData> {
  const [queue, interactions, sales, dutySchedule] = await Promise.all([
    apiGet<QueueItem[]>('/dailyQueue'),
    apiGet<Interaction[]>('/interactions'),
    apiGet<Sale[]>('/sales'),
    apiGet<DutyShift[]>('/dutySchedule'),
  ])
  return { queue, interactions, sales, dutySchedule }
}

export function setQueueItemCompletion(
  itemId: string,
  completedAt: string | null,
): Promise<QueueItem> {
  return apiPatch<QueueItem>(`/dailyQueue/${itemId}`, { completedAt })
}

export async function registerContact(
  item: QueueItem,
  createdAt: string,
): Promise<{ item: QueueItem; interaction: Interaction }> {
  const interaction = await apiPost<Interaction>('/interactions', {
    queueItemId: item.id,
    brokerId: item.brokerId,
    kind: item.kind,
    createdAt,
  })
  const updated = await apiPatch<QueueItem>(`/dailyQueue/${item.id}`, {
    lastContactAt: createdAt,
  })
  return { item: updated, interaction }
}
