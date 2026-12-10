import type { QueueBadgeTone, QueueEntry } from './performance-metrics'

const badgeToneClasses: Record<QueueBadgeTone, string> = {
  overdue: 'bg-light-error-container text-light-on-error-container',
  stale: 'bg-warning-container text-on-warning-container',
  visit: 'bg-success-container text-on-success-container',
  done: 'bg-light-surface-variant text-light-on-surface',
}

const actionBase =
  'inline-flex items-center gap-1 px-3 py-1.5 rounded-md font-body text-label-md disabled:opacity-50'

interface QueueItemCardProps {
  entry: QueueEntry
  isBusy: boolean
  onToggleDone: (entry: QueueEntry) => void
  onRegisterContact: (entry: QueueEntry) => void
  /** Item de outro corretor (corretor vendo a equipe): mostra de quem é e não tem ações. */
  ownerName?: string
}

function QueueItemCard({ entry, isBusy, onToggleDone, onRegisterContact, ownerName }: QueueItemCardProps) {
  const isTask = entry.item.kind === 'tarefa'
  const borderClass =
    entry.isDone
      ? 'bg-light-surface-container-low/90 border-light-outline-variant/40'
      : entry.badgeTone === 'overdue'
        ? 'bg-light-surface-container-lowest border-light-error/30'
        : 'bg-light-surface-container-lowest border-light-outline-variant/40'

  return (
    <article
      className={`p-3.5 rounded-md border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${borderClass}`}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <span
          className={`px-2.5 py-1 rounded-full font-mono text-mono-sm font-semibold shrink-0 tabular-nums ${badgeToneClasses[entry.badgeTone]}`}
        >
          {entry.badge}
        </span>
        <div className="flex flex-col min-w-0">
          <span
            className={`font-body text-title-md text-light-on-surface${entry.isDone ? ' line-through' : ''}`}
          >
            {entry.title}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {entry.description}
            {ownerName && ` · Corretor: ${ownerName}`}
          </span>
        </div>
      </div>

      {!ownerName && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isTask &&
            (entry.isDone ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onToggleDone(entry)}
                className={`${actionBase} bg-light-surface-variant text-light-on-surface hover:bg-light-surface-container-high transition-colors`}
              >
                <span>Reabrir</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onToggleDone(entry)}
                className={`${actionBase} bg-success text-on-success hover:opacity-90 transition-opacity`}
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  check
                </span>
                <span>Concluir</span>
              </button>
            ))}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRegisterContact(entry)}
            className={`${actionBase} bg-light-primary text-light-on-primary hover:opacity-90 transition-opacity`}
          >
            <span>Registrar Contato</span>
          </button>
          <button
            type="button"
            title="Em breve"
            className={`${actionBase} bg-light-surface-container text-light-on-surface hover:bg-light-surface-container-high transition-colors`}
          >
            <span>Abrir Lead</span>
          </button>
        </div>
      )}
    </article>
  )
}

export default QueueItemCard
