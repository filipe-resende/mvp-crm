/** `tarefa`: tarefa com vencimento; `lead`: lead aguardando contato; `visita`: lead em etapa de visita. */
export type QueueItemKind = 'tarefa' | 'lead' | 'visita'

/** Item da fila diária. `brokerId` nulo significa fila do gestor (leads ainda não distribuídos). */
export interface QueueItem {
  id: string
  kind: QueueItemKind
  brokerId: string | null
  leadName: string | null
  phone: string | null
  stageId: string | null
  dueDate: string | null
  lastContactAt: string | null
  completedAt: string | null
}

export interface Interaction {
  id: string
  queueItemId: string
  brokerId: string | null
  kind: QueueItemKind
  createdAt: string
}

export interface Sale {
  id: string
  brokerId: string
  leadName: string
  value: number
  closedAt: string
}

export interface DutyShift {
  id: string
  date: string
  brokerIds: string[]
}
