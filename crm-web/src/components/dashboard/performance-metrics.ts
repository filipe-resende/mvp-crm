import type { Interaction, QueueItem, Sale } from '../../types/performance'

const SAO_PAULO_TIME_ZONE = 'America/Sao_Paulo'
const isoDateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: SAO_PAULO_TIME_ZONE })
const fullDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: SAO_PAULO_TIME_ZONE,
  dateStyle: 'full',
})

/** Data (aaaa-mm-dd) no horário oficial de Brasília. */
export function toSaoPauloDate(value: Date | string): string {
  return isoDateFormatter.format(typeof value === 'string' ? new Date(value) : value)
}

export function formatFullDate(value: Date): string {
  return fullDateFormatter.format(value)
}

function daysBetween(fromIsoDate: string, toIsoDate: string): number {
  const toUtc = (iso: string) => {
    const [year, month, day] = iso.split('-').map(Number)
    return Date.UTC(year, month - 1, day)
  }
  return Math.round((toUtc(toIsoDate) - toUtc(fromIsoDate)) / 86_400_000)
}

export type PerformanceScope =
  | { kind: 'me' }
  | { kind: 'team' }
  | { kind: 'broker'; brokerId: string }

/** "Minha Performance" do gestor usa os itens sem corretor (fila de distribuição). */
export function isInScope(brokerId: string | null, scope: PerformanceScope): boolean {
  if (scope.kind === 'team') return true
  if (scope.kind === 'me') return brokerId === null
  return brokerId === scope.brokerId
}

export type QueueCategory = 'vencida' | 'visita' | 'novo'

export type QueueBadgeTone = 'overdue' | 'stale' | 'visit' | 'done'

export interface QueueEntry {
  item: QueueItem
  category: QueueCategory
  isDone: boolean
  /** Dias de atraso (tarefas) ou sem contato (leads/visitas). */
  delay: number
  badge: string
  badgeTone: QueueBadgeTone
  title: string
  description: string
}

const CATEGORY_BY_KIND: Record<QueueItem['kind'], QueueCategory> = {
  tarefa: 'vencida',
  visita: 'visita',
  lead: 'novo',
}

const CATEGORY_PRIORITY: Record<QueueCategory, number> = { vencida: 0, visita: 1, novo: 2 }

function formatDueDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

/**
 * Monta a fila única do dia: tarefas vencidas e de hoje, visitas e leads pendentes,
 * ordenados por prioridade e atraso. Itens concluídos hoje vão para o fim da fila.
 */
export function buildQueue(
  items: QueueItem[],
  today: string,
  stageNames: Record<string, string>,
): QueueEntry[] {
  const entries: QueueEntry[] = []

  for (const item of items) {
    const category = CATEGORY_BY_KIND[item.kind]

    if (item.kind === 'tarefa') {
      if (!item.dueDate || item.dueDate > today) continue
      if (item.completedAt && toSaoPauloDate(item.completedAt) !== today) continue
      const delay = daysBetween(item.dueDate, today)
      const isDone = item.completedAt !== null
      entries.push({
        item,
        category,
        isDone,
        delay,
        badge: delay > 0 ? `${delay}d de atraso` : 'vence hoje',
        badgeTone: isDone ? 'done' : 'overdue',
        title: `Lead: ${item.leadName ?? 'Sem nome'}`,
        description:
          delay > 0 ? `Vencida em ${formatDueDate(item.dueDate)}` : 'Vence hoje',
      })
      continue
    }

    const lastContactDate = item.lastContactAt ? toSaoPauloDate(item.lastContactAt) : today
    const delay = daysBetween(lastContactDate, today)
    const isDone = delay === 0
    const stageName = item.stageId ? (stageNames[item.stageId] ?? item.stageId) : '—'
    entries.push({
      item,
      category,
      isDone,
      delay,
      badge: isDone ? 'contato hoje' : `${delay}d sem contato`,
      badgeTone: isDone ? 'done' : category === 'visita' ? 'visit' : 'stale',
      title: `Etapa: ${stageName} • Tel: ${item.phone ?? '—'}`,
      description: isDone
        ? 'Contato registrado hoje.'
        : `Sem contato há ${delay} ${delay === 1 ? 'dia' : 'dias'}. Agende ou ligue para reaquecer o lead.`,
    })
  }

  return entries.sort(
    (a, b) =>
      Number(a.isDone) - Number(b.isDone) ||
      CATEGORY_PRIORITY[a.category] - CATEGORY_PRIORITY[b.category] ||
      b.delay - a.delay,
  )
}

export interface PerformanceSummary {
  leadsWorked: number
  interactions: number
  visits: number
  tasksDone: number
  tasksPending: number
  salesValue: number
}

export function summarizePerformance(
  items: QueueItem[],
  interactions: Interaction[],
  sales: Sale[],
  today: string,
  scope: PerformanceScope,
): PerformanceSummary {
  const todayInteractions = interactions.filter(
    (interaction) =>
      isInScope(interaction.brokerId, scope) && toSaoPauloDate(interaction.createdAt) === today,
  )
  const tasks = items.filter((item) => item.kind === 'tarefa')

  return {
    leadsWorked: new Set(todayInteractions.map((interaction) => interaction.queueItemId)).size,
    interactions: todayInteractions.length,
    visits: todayInteractions.filter((interaction) => interaction.kind === 'visita').length,
    tasksDone: tasks.filter(
      (item) => item.completedAt && toSaoPauloDate(item.completedAt) === today,
    ).length,
    tasksPending: tasks.filter(
      (item) => !item.completedAt && item.dueDate !== null && item.dueDate <= today,
    ).length,
    salesValue: sales
      .filter((sale) => isInScope(sale.brokerId, scope) && toSaoPauloDate(sale.closedAt) === today)
      .reduce((sum, sale) => sum + sale.value, 0),
  }
}
