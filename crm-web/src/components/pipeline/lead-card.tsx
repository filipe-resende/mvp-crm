import { useState, type DragEvent } from 'react'
import type {
  Broker,
  IncomeRange,
  Lead,
  Origin,
  Stage,
} from '../../types/pipeline'
import { buildWhatsAppUrl, formatDateTime } from '../../utils/format'
import { incomeToneClasses, temperatureConfig } from './pipeline-styles'

export const LEAD_DRAG_TYPE = 'application/x-jpaiva-lead'

interface LeadCardProps {
  lead: Lead
  stages: Stage[]
  broker: Broker | undefined
  origin: Origin | undefined
  incomeRange: IncomeRange | undefined
  isBusy: boolean
  onMove: (lead: Lead, toStageId: string) => void
  onDelete: (lead: Lead) => void
}

const actionRowClass =
  'grid rounded-sm overflow-hidden border border-light-outline-variant/60 divide-x divide-light-outline-variant/50'

function LeadCard({
  lead,
  stages,
  broker,
  origin,
  incomeRange,
  isBusy,
  onMove,
  onDelete,
}: LeadCardProps) {
  const [isMoving, setIsMoving] = useState(false)
  const temperature = temperatureConfig[lead.temperature]
  const incomeTone = incomeToneClasses[incomeRange?.tone ?? 'neutral']
  const brokerLabel = broker?.shortName ?? 'Sem corretor'

  function handleDragStart(event: DragEvent<HTMLElement>) {
    event.dataTransfer.setData(LEAD_DRAG_TYPE, lead.id)
    event.dataTransfer.effectAllowed = 'move'
  }

  return (
    <article
      draggable={!isBusy}
      onDragStart={handleDragStart}
      aria-busy={isBusy}
      className={`p-3.5 rounded-md bg-light-surface-container-lowest/90 border border-light-surface-container-lowest ring-1 ring-light-outline-variant/30 shadow-sm flex flex-col gap-2.5 ${isBusy ? 'opacity-60' : 'cursor-grab active:cursor-grabbing'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-body text-title-md text-light-on-surface">{lead.name}</h3>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-body text-label-lg font-semibold shadow-sm shrink-0 ${temperature.badge}`}
        >
          <span className="material-symbols-outlined text-title-md icon-filled" aria-hidden="true">
            {temperature.icon}
          </span>
          <span>{temperature.label}</span>
        </span>
      </div>

      <div className="flex flex-col gap-1 font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="material-symbols-outlined text-body-md text-light-primary shrink-0 icon-filled"
            aria-hidden="true"
          >
            call
          </span>
          <span>{lead.primaryPhone}</span>
        </span>
        {lead.secondaryPhone && (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="material-symbols-outlined text-body-md text-light-on-surface-variant/70 shrink-0"
              aria-hidden="true"
            >
              call
            </span>
            <span>{lead.secondaryPhone}</span>
          </span>
        )}
      </div>

      {incomeRange && (
        <div
          className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded-md tabular-nums ${incomeTone.container}`}
        >
          <span className="inline-flex items-center gap-1.5 font-body text-label-sm">
            <span
              className={`material-symbols-outlined text-body-md icon-filled ${incomeTone.icon}`}
              aria-hidden="true"
            >
              payments
            </span>
            <span>Renda</span>
          </span>
          <span className="font-mono text-body-sm font-bold">{incomeRange.shortLabel}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-body text-label-sm">
          Origem: {origin?.name ?? 'Não informada'}
        </span>
        {lead.referredBy && (
          <span className="px-2 py-0.5 rounded-full bg-accent/15 text-light-secondary font-body text-label-sm">
            Indicação: {lead.referredBy}
          </span>
        )}
        <span className="px-2 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm">
          Corretor: {brokerLabel}
        </span>
        <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-mono text-mono-sm tabular-nums">
          {formatDateTime(lead.createdAt)}
        </span>
      </div>

      <div className={`${actionRowClass} grid-cols-2 bg-light-surface-container/60`}>
        <button
          type="button"
          title={broker?.name ?? 'Sem corretor'}
          className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-light-on-surface font-body text-label-md hover:bg-light-surface-variant transition-colors duration-150 ease-out min-w-0"
        >
          <span
            className="material-symbols-outlined text-title-md text-light-on-surface-variant icon-filled"
            aria-hidden="true"
          >
            person
          </span>
          <span className="truncate">{brokerLabel}</span>
        </button>
        <button
          type="button"
          className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 bg-light-surface-variant/80 text-light-primary font-body text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors duration-150 ease-out"
        >
          <span className="material-symbols-outlined text-title-md icon-filled" aria-hidden="true">
            send
          </span>
          <span>Encaminhar</span>
        </button>
      </div>

      <div className={`${actionRowClass} grid-cols-2`}>
        <a
          href={buildWhatsAppUrl(lead.primaryPhone)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 bg-success-container text-on-success-container font-body text-label-md hover:opacity-90 transition-opacity duration-150 ease-out"
        >
          <span className="material-symbols-outlined text-title-md text-success icon-filled" aria-hidden="true">
            chat
          </span>
          <span>WhatsApp</span>
        </a>
        <button
          type="button"
          className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 bg-warning-container text-on-warning-container font-body text-label-md hover:opacity-90 transition-opacity duration-150 ease-out"
        >
          <span className="material-symbols-outlined text-title-md text-warning icon-filled" aria-hidden="true">
            phone_callback
          </span>
          <span>Retornar</span>
        </button>
      </div>

      <div className={`${actionRowClass} grid-cols-3 bg-light-surface-container-low/70`}>
        <button
          type="button"
          disabled={isBusy}
          aria-expanded={isMoving}
          onClick={() => setIsMoving((moving) => !moving)}
          className="inline-flex items-center justify-center gap-1.5 py-2 px-2 text-light-on-surface hover:bg-light-surface-variant font-body text-label-sm transition-colors duration-150 ease-out disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-title-md text-light-primary icon-filled" aria-hidden="true">
            drive_file_move
          </span>
          <span>Mover</span>
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onDelete(lead)}
          className="inline-flex items-center justify-center gap-1.5 py-2 px-2 text-light-on-error-container hover:bg-light-error-container/70 font-body text-label-sm transition-colors duration-150 ease-out disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-title-md text-light-error icon-filled" aria-hidden="true">
            delete_forever
          </span>
          <span>Excluir</span>
        </button>
        <button
          type="button"
          className="inline-flex items-center justify-center gap-1.5 py-2 px-2 text-light-on-surface hover:bg-light-surface-variant font-body text-label-sm transition-colors duration-150 ease-out"
        >
          <span
            className="material-symbols-outlined text-title-md text-light-on-surface-variant icon-filled"
            aria-hidden="true"
          >
            visibility
          </span>
          <span>Ver lead</span>
        </button>
      </div>

      {isMoving && (
        <label className="flex flex-col gap-1">
          <span className="font-body text-label-sm text-light-on-surface-variant">
            Mover para a etapa
          </span>
          <select
            autoFocus
            value={lead.stageId}
            onChange={(event) => {
              setIsMoving(false)
              onMove(lead, event.target.value)
            }}
            className="w-full rounded-md border-light-outline-variant/60 bg-light-surface-container-lowest/85 text-body-sm font-body text-light-on-surface focus:border-light-primary focus:ring-light-primary"
          >
            {stages.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.order}. {stage.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </article>
  )
}

export default LeadCard
