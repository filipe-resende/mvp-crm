import { useEffect, useRef, useState, type DragEvent } from 'react'
import type { Broker, IncomeRange, Lead, Origin, Stage, Typology } from '@/types/pipeline'
import LeadCard, { LEAD_DRAG_TYPE } from './lead-card'
import type { LeadAttribute } from './lead-attribute-drag'
import ForwardLeadsDialog, { type ForwardTarget } from './forward-leads-dialog'
import type { Team } from '@/services/team.service'
import { BROKER_STAGE_VIEW, LOST_STAGE_ID, LOST_STAGE_PREVIEW } from './broker-stages'
import { stageToneClasses } from './pipeline-styles'

interface StageColumnProps {
  stage: Stage
  stages: Stage[]
  leads: Lead[]
  /** Total da coluna (com os filtros), não só os leads carregados. */
  count: number
  /** Há mais leads na API além dos carregados (rolagem infinita). */
  hasMore?: boolean
  isLoadingMore?: boolean
  onLoadMore?: () => void
  busyLeadIds: ReadonlySet<string>
  brokers: Broker[]
  /** Equipes para encaminhar os leads de Encaminhar (quem vê todas as equipes). */
  teams?: Team[]
  brokersById: ReadonlyMap<string, Broker>
  originsById: ReadonlyMap<string, Origin>
  incomeRangesById: ReadonlyMap<string, IncomeRange>
  typologiesById: ReadonlyMap<string, Typology>
  onMove: (lead: Lead, toStageId: string) => void
  onDelete: (lead: Lead) => void
  onSchedule: (lead: Lead) => void
  onOpenDetails: (lead: Lead) => void
  /** Corretor: puxa um lead do histórico de "Lead Recebido" (oferecido a ele, ainda sem corretor). */
  onStartAttendance?: (lead: Lead) => void
  onChangeAttribute: (lead: Lead, attribute: LeadAttribute) => void
  onForward: (lead: Lead) => void
  /** Encaminha os leads; devolve `true` se todos foram gravados. */
  onBulkForward: (leads: Lead[], target: ForwardTarget, note: string) => Promise<boolean>
  onDropLead: (leadId: string, toStageId: string) => void
  /** Visão do corretor: nomes e cores das colunas do "Meu Pipeline", sem encaminhar em massa. */
  isBrokerView?: boolean
  /** Coluna de leads já encaminhados pelo corretor: só consulta, sem arrastar. */
  isReadOnly?: boolean
}

function StageColumn({
  stage,
  stages,
  leads,
  count,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  busyLeadIds,
  brokers,
  teams,
  brokersById,
  originsById,
  incomeRangesById,
  typologiesById,
  onMove,
  onDelete,
  onSchedule,
  onOpenDetails,
  onStartAttendance,
  onChangeAttribute,
  onForward,
  onBulkForward,
  onDropLead,
  isBrokerView = false,
  isReadOnly = false,
}: StageColumnProps) {
  const [isDragOver, setIsDragOver] = useState(false)
  const [isAllSelected, setIsAllSelected] = useState(false)
  const [isBulkDialogOpen, setIsBulkDialogOpen] = useState(false)
  const brokerView = isBrokerView ? BROKER_STAGE_VIEW[stage.id] : undefined
  const tone = brokerView ?? stageToneClasses[stage.tone]
  const stageName = brokerView?.name ?? stage.name
  // Na visão do corretor a coluna de perdidos mostra só os mais recentes.
  const visibleLeads = isBrokerView && stage.id === LOST_STAGE_ID ? leads.slice(0, LOST_STAGE_PREVIEW) : leads
  const isPreview = visibleLeads.length < leads.length
  const hiddenCount = isPreview ? count - visibleLeads.length : 0
  const canLoadMore = hasMore && !isPreview
  const listRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)

  // Rolagem infinita: ao chegar perto do fim da lista da coluna, pede a próxima página.
  useEffect(() => {
    const list = listRef.current
    const sentinel = sentinelRef.current
    if (!list || !sentinel || !canLoadMore || isLoadingMore || !onLoadMore) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoadMore()
      },
      { root: list, rootMargin: '0px 0px 240px 0px' },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [canLoadMore, isLoadingMore, onLoadMore, leads.length])
  const bulkCount = isAllSelected ? leads.length : 0

  async function handleBulkForward(target: ForwardTarget, note: string): Promise<boolean> {
    const isDone = await onBulkForward(leads, target, note)
    if (isDone) {
      setIsBulkDialogOpen(false)
      setIsAllSelected(false)
    }
    return isDone
  }

  function handleDragOver(event: DragEvent<HTMLElement>) {
    if (isReadOnly || !event.dataTransfer.types.includes(LEAD_DRAG_TYPE)) return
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
      aria-label={`${stage.order}. ${stageName}`}
      onDragOver={handleDragOver}
      onDragLeave={(event) => {
        const next = event.relatedTarget
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
          setIsDragOver(false)
        }
      }}
      onDrop={handleDrop}
      className={`w-80 shrink-0 p-3.5 rounded-lg overflow-hidden border border-light-outline-variant/90 ring-1 flex flex-col gap-3 shadow-sm transition-[box-shadow,background-color] duration-200 ease-out motion-reduce:transition-none ${isDragOver ? 'ring-2 ring-light-primary bg-light-primary/5' : 'ring-light-outline/30 bg-light-surface-container-low/70'}`}
    >
      <header
        className={`flex items-center justify-between gap-2 -mx-3.5 -mt-3.5 px-4 py-3 border-b border-light-outline-variant/40 ${tone.header}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <h2 className={`font-headline text-title-md ${isBrokerView ? 'truncate' : ''}`}>
            {stage.order}. {stageName}
          </h2>
          {brokerView?.subtitle && (
            <span className="px-2 py-0.5 rounded-full bg-light-on-primary/15 font-body text-label-sm shrink-0">
              {brokerView.subtitle}
            </span>
          )}
        </div>
        <span className={`px-2.5 py-0.5 rounded-full font-mono text-mono-sm tabular-nums shrink-0 ${tone.badge}`}>
          {count}
        </span>
      </header>

      {stage.allowsBulkForward && !isBrokerView && (
        <div className="flex flex-col gap-2 p-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/30">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isAllSelected}
              onChange={(event) => setIsAllSelected(event.target.checked)}
              className="rounded-sm border-light-outline-variant text-light-primary focus:ring-light-primary"
            />
            <span className="font-body text-body-sm text-light-on-surface">Selecionar todos</span>
          </label>
          <button
            type="button"
            disabled={bulkCount === 0}
            aria-haspopup="dialog"
            onClick={() => setIsBulkDialogOpen(true)}
            className="w-full py-1.5 px-3 rounded-md bg-light-surface-variant text-light-primary font-body text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors duration-150 ease-out disabled:opacity-60 disabled:hover:bg-light-surface-variant disabled:hover:text-light-primary"
          >
            Encaminhar em massa ({bulkCount})
          </button>
          {isBulkDialogOpen && bulkCount > 0 && (
            <ForwardLeadsDialog
              leads={leads}
              brokers={brokers}
              teams={teams}
              onClose={() => setIsBulkDialogOpen(false)}
              onConfirm={handleBulkForward}
            />
          )}
        </div>
      )}

      {leads.length === 0 && isBrokerView ? (
        <div className="p-6 rounded-md bg-light-surface-container-lowest/50 border border-dashed border-light-outline-variant/60 text-center font-body text-body-sm text-light-on-surface-variant">
          Nenhum lead nesta fase
        </div>
      ) : leads.length === 0 ? (
        <div className="py-8 px-4 rounded-md border border-dashed border-light-outline-variant/60 flex flex-col items-center justify-center text-center gap-1.5">
          <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">
            inbox
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant">Nenhum lead nesta fase</p>
        </div>
      ) : (
        <div
          ref={listRef}
          className="flex flex-col gap-3 max-h-[calc(100vh-15rem)] min-h-40 overflow-y-auto overscroll-contain -mr-2 pr-2 [scrollbar-width:thin]"
        >
          {visibleLeads.map((lead) => (
            <LeadCard
              key={lead.id}
              lead={lead}
              stages={stages}
              broker={lead.brokerId ? brokersById.get(lead.brokerId) : undefined}
              offeredTo={lead.offeredToBrokerId ? brokersById.get(lead.offeredToBrokerId) : undefined}
              origin={originsById.get(lead.originId)}
              incomeRange={lead.incomeRangeId ? incomeRangesById.get(lead.incomeRangeId) : undefined}
              typology={lead.typologyId ? typologiesById.get(lead.typologyId) : undefined}
              isBusy={busyLeadIds.has(lead.id)}
              onMove={onMove}
              onDelete={onDelete}
              onSchedule={onSchedule}
              onOpenDetails={onOpenDetails}
              onStartAttendance={isBrokerView && !lead.brokerId ? onStartAttendance : undefined}
              onChangeAttribute={onChangeAttribute}
              onForward={onForward}
              isBrokerView={isBrokerView}
              // Corretor: lead que a roleta ofereceu e segue sem corretor fica como histórico (não é dele).
              isReadOnly={isReadOnly || (isBrokerView && !lead.brokerId)}
            />
          ))}
          {canLoadMore && (
            <div ref={sentinelRef} className="flex flex-col gap-3" aria-live="polite">
              {isLoadingMore ? (
                <>
                  <div className="skeleton h-28 rounded-md" aria-hidden="true" />
                  <span className="sr-only">Carregando mais leads</span>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onLoadMore}
                  className="py-2 rounded-md font-body text-label-md text-light-primary hover:bg-light-surface-container-lowest transition-colors"
                >
                  Carregar mais ({count - leads.length})
                </button>
              )}
            </div>
          )}
          {hiddenCount > 0 && (
            <div className="p-3 rounded-md bg-light-surface-container-lowest/60 border border-dashed border-light-outline-variant text-center font-body text-body-sm text-light-on-surface-variant">
              + {hiddenCount} leads perdidos nesta etapa
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export default StageColumn
