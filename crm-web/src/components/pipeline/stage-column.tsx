import { useState, type DragEvent } from 'react'
import type {
  Broker,
  IncomeRange,
  Lead,
  Origin,
  Stage,
} from '../../types/pipeline'
import LeadCard, { LEAD_DRAG_TYPE } from './lead-card'
import { stageToneClasses } from './pipeline-styles'

interface StageColumnProps {
  stage: Stage
  stages: Stage[]
  leads: Lead[]
  count: number
  busyLeadIds: ReadonlySet<string>
  brokersById: ReadonlyMap<string, Broker>
  originsById: ReadonlyMap<string, Origin>
  incomeRangesById: ReadonlyMap<string, IncomeRange>
  onMove: (lead: Lead, toStageId: string) => void
  onDelete: (lead: Lead) => void
  onDropLead: (leadId: string, toStageId: string) => void
}

function StageColumn({
  stage,
  stages,
  leads,
  count,
  busyLeadIds,
  brokersById,
  originsById,
  incomeRangesById,
  onMove,
  onDelete,
  onDropLead,
}: StageColumnProps) {
  const [isDragOver, setIsDragOver] = useState(false)
  const [isAllSelected, setIsAllSelected] = useState(false)
  const tone = stageToneClasses[stage.tone]
  const bulkCount = isAllSelected ? leads.length : 0

  function handleDragOver(event: DragEvent<HTMLElement>) {
    if (!event.dataTransfer.types.includes(LEAD_DRAG_TYPE)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setIsDragOver(true)
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setIsDragOver(false)
    const leadId = event.dataTransfer.getData(LEAD_DRAG_TYPE)
    if (leadId) {
      onDropLead(leadId, stage.id)
    }
  }

  return (
    <section
      aria-label={`${stage.order}. ${stage.name}`}
      onDragOver={handleDragOver}
      onDragLeave={(event) => {
        const next = event.relatedTarget
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
          setIsDragOver(false)
        }
      }}
      onDrop={handleDrop}
      className={`w-80 shrink-0 p-3.5 rounded-lg overflow-hidden bg-light-surface-container-low/70 backdrop-blur-xl border border-light-outline-variant/90 ring-1 flex flex-col gap-3 shadow-sm transition-shadow ${isDragOver ? 'ring-2 ring-light-primary' : 'ring-light-outline/30'}`}
    >
      <header
        className={`flex items-center justify-between gap-2 -mx-3.5 -mt-3.5 px-4 py-3 border-b border-light-outline-variant/40 ${tone.header}`}
      >
        <h2 className="font-headline text-title-md">
          {stage.order}. {stage.name}
        </h2>
        <span
          className={`px-2.5 py-0.5 rounded-full font-mono text-mono-sm tabular-nums shrink-0 ${tone.badge}`}
        >
          {count}
        </span>
      </header>

      {stage.allowsBulkForward && (
        <div className="flex flex-col gap-2 p-2.5 rounded-md bg-light-surface-container-lowest/70 border border-light-outline-variant/30">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isAllSelected}
              onChange={(event) => setIsAllSelected(event.target.checked)}
              className="rounded-sm border-light-outline-variant text-light-primary focus:ring-light-primary"
            />
            <span className="font-body text-body-sm text-light-on-surface">
              Selecionar todos
            </span>
          </label>
          <button
            type="button"
            disabled={bulkCount === 0}
            className="w-full py-1.5 px-3 rounded-md bg-light-surface-variant text-light-primary font-body text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors duration-150 ease-out disabled:opacity-60 disabled:hover:bg-light-surface-variant disabled:hover:text-light-primary"
          >
            Encaminhar em massa ({bulkCount})
          </button>
        </div>
      )}

      {leads.length === 0 ? (
        <div className="py-8 px-4 rounded-md border border-dashed border-light-outline-variant/60 flex flex-col items-center justify-center text-center gap-1.5">
          <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">
            inbox
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Nenhum lead nesta fase
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {leads.map((lead) => (
            <LeadCard
              key={lead.id}
              lead={lead}
              stages={stages}
              broker={lead.brokerId ? brokersById.get(lead.brokerId) : undefined}
              origin={originsById.get(lead.originId)}
              incomeRange={
                lead.incomeRangeId ? incomeRangesById.get(lead.incomeRangeId) : undefined
              }
              isBusy={busyLeadIds.has(lead.id)}
              onMove={onMove}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </section>
  )
}

export default StageColumn
