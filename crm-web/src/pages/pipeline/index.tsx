import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import FilterPanel from '../../components/pipeline/filter-panel'
import {
  INITIAL_FILTERS,
  filterLeads,
  hasActiveFilters,
  type PipelineFilters,
} from '../../components/pipeline/pipeline-filters'
import StageColumn from '../../components/pipeline/stage-column'
import {
  deleteLead,
  fetchPipelineData,
  moveLead,
} from '../../services/pipeline.service'
import type { Lead, PipelineData } from '../../types/pipeline'

type PipelineTab = 'geral' | 'follow-up'

const FOLLOW_UP_STAGE_ID = 'follow-up'
const SLIDER_MAX = 1000

const headerActionClass =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-150 ease-out'

function applyMove(
  data: PipelineData,
  leadId: string,
  fromStageId: string,
  toStageId: string,
): PipelineData {
  return {
    ...data,
    leads: data.leads.map((lead) =>
      lead.id === leadId ? { ...lead, stageId: toStageId } : lead,
    ),
    stages: data.stages.map((stage) => {
      if (stage.id === fromStageId) {
        return { ...stage, total: Math.max(0, stage.total - 1) }
      }
      if (stage.id === toStageId) {
        return { ...stage, total: stage.total + 1 }
      }
      return stage
    }),
  }
}

function applyStageTotalDelta(
  data: PipelineData,
  stageId: string,
  delta: number,
): PipelineData['stages'] {
  return data.stages.map((stage) =>
    stage.id === stageId
      ? { ...stage, total: Math.max(0, stage.total + delta) }
      : stage,
  )
}

function PipelinePage() {
  const [data, setData] = useState<PipelineData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [activeTab, setActiveTab] = useState<PipelineTab>('geral')
  const [filters, setFilters] = useState<PipelineFilters>(INITIAL_FILTERS)
  const [busyLeadIds, setBusyLeadIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const [scrollProgress, setScrollProgress] = useState(0)
  const boardRef = useRef<HTMLElement>(null)

  useEffect(() => {
    let isCancelled = false

    fetchPipelineData()
      .then((pipelineData) => {
        if (isCancelled) return
        setData(pipelineData)
        setLoadError(null)
      })
      .catch(() => {
        if (isCancelled) return
        setLoadError(
          'Não foi possível carregar o pipeline. Confirme se a API mock (json-server) está em execução.',
        )
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [reloadKey])

  const lookups = useMemo(
    () => ({
      brokersById: new Map(data?.brokers.map((item) => [item.id, item])),
      originsById: new Map(data?.origins.map((item) => [item.id, item])),
      incomeRangesById: new Map(
        data?.incomeRanges.map((item) => [item.id, item]),
      ),
    }),
    [data],
  )

  const isFiltering = hasActiveFilters(filters)

  const leadsByStage = useMemo(() => {
    const grouped = new Map<string, Lead[]>()
    for (const lead of filterLeads(data?.leads ?? [], filters)) {
      const stageLeads = grouped.get(lead.stageId) ?? []
      stageLeads.push(lead)
      grouped.set(lead.stageId, stageLeads)
    }
    for (const stageLeads of grouped.values()) {
      stageLeads.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    }
    return grouped
  }, [data, filters])

  const stages = data?.stages ?? []
  const totalLeads = stages.reduce((sum, stage) => sum + stage.total, 0)
  const followUpTotal =
    stages.find((stage) => stage.id === FOLLOW_UP_STAGE_ID)?.total ?? 0
  const visibleStages =
    activeTab === 'follow-up'
      ? stages.filter((stage) => stage.id === FOLLOW_UP_STAGE_ID)
      : stages

  const setLeadBusy = useCallback((leadId: string, isBusy: boolean) => {
    setBusyLeadIds((current) => {
      const next = new Set(current)
      if (isBusy) next.add(leadId)
      else next.delete(leadId)
      return next
    })
  }, [])

  async function handleMove(lead: Lead, toStageId: string) {
    if (!data || lead.stageId === toStageId || busyLeadIds.has(lead.id)) return

    const fromStage = data.stages.find((stage) => stage.id === lead.stageId)
    const toStage = data.stages.find((stage) => stage.id === toStageId)
    if (!fromStage || !toStage) return

    setActionError(null)
    setLeadBusy(lead.id, true)
    setData((current) =>
      current ? applyMove(current, lead.id, fromStage.id, toStage.id) : current,
    )

    try {
      await moveLead(lead, fromStage, toStage)
    } catch {
      setData((current) =>
        current
          ? applyMove(current, lead.id, toStage.id, fromStage.id)
          : current,
      )
      setActionError(`Não foi possível mover o lead ${lead.name}.`)
    } finally {
      setLeadBusy(lead.id, false)
    }
  }

  function handleDropLead(leadId: string, toStageId: string) {
    const lead = data?.leads.find((item) => item.id === leadId)
    if (lead) {
      void handleMove(lead, toStageId)
    }
  }

  async function handleDelete(lead: Lead) {
    if (!data || busyLeadIds.has(lead.id)) return

    const stage = data.stages.find((item) => item.id === lead.stageId)
    if (!stage) return

    if (!window.confirm(`Excluir o lead ${lead.name}? Esta ação não pode ser desfeita.`)) {
      return
    }

    setActionError(null)
    setLeadBusy(lead.id, true)
    setData((current) =>
      current
        ? {
            ...current,
            leads: current.leads.filter((item) => item.id !== lead.id),
            stages: applyStageTotalDelta(current, stage.id, -1),
          }
        : current,
    )

    try {
      await deleteLead(lead, stage)
    } catch {
      setData((current) =>
        current
          ? {
              ...current,
              leads: [...current.leads, lead],
              stages: applyStageTotalDelta(current, stage.id, 1),
            }
          : current,
      )
      setActionError(`Não foi possível excluir o lead ${lead.name}.`)
    } finally {
      setLeadBusy(lead.id, false)
    }
  }

  function handleRetry() {
    setIsLoading(true)
    setLoadError(null)
    setReloadKey((key) => key + 1)
  }

  function handleBoardScroll() {
    const board = boardRef.current
    if (!board) return
    const maxScroll = board.scrollWidth - board.clientWidth
    setScrollProgress(
      maxScroll > 0 ? Math.round((board.scrollLeft / maxScroll) * SLIDER_MAX) : 0,
    )
  }

  function handleSliderChange(value: number) {
    setScrollProgress(value)
    const board = boardRef.current
    if (!board) return
    const maxScroll = board.scrollWidth - board.clientWidth
    if (maxScroll > 0) {
      board.scrollLeft = (value / SLIDER_MAX) * maxScroll
    }
  }

  function renderTab(tab: PipelineTab, label: string, count: number) {
    const isActive = activeTab === tab
    return (
      <button
        type="button"
        role="tab"
        aria-selected={isActive}
        onClick={() => setActiveTab(tab)}
        className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-sm transition-colors duration-150 ease-out ${
          isActive
            ? 'bg-light-primary text-light-on-primary shadow-sm'
            : 'text-light-on-surface-variant hover:text-light-on-surface'
        }`}
      >
        <span className="font-body text-label-md">{label}</span>
        <span
          className={`px-1.5 py-0.5 rounded-full font-mono text-mono-sm tabular-nums ${
            isActive
              ? 'bg-light-on-primary/20 text-light-on-primary'
              : 'bg-light-surface-container text-light-on-surface-variant'
          }`}
        >
          {count}
        </span>
      </button>
    )
  }

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-4">
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Pipeline
          </h1>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container shrink-0">
            <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
            <span className="font-body text-label-md">Sincronizado em Tempo Real</span>
          </span>
        </div>

        <div className="inline-flex flex-wrap items-center p-1 rounded-md bg-light-surface-container-lowest/80 backdrop-blur-xl border border-light-outline-variant/50 shadow-sm gap-1 shrink-0">
          <button type="button" className={headerActionClass}>
            <span className="material-symbols-outlined text-title-md text-accent" aria-hidden="true">
              casino
            </span>
            <span className="font-body text-label-md">Roleta do Dia</span>
          </button>
          <span aria-hidden="true" className="h-5 w-px bg-light-outline-variant/40" />
          <button type="button" className={headerActionClass} onClick={handleRetry}>
            <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
              sync
            </span>
            <span className="font-body text-label-md">Sincronizar Meta</span>
          </button>
          <span aria-hidden="true" className="h-5 w-px bg-light-outline-variant/40" />
          <button type="button" className={headerActionClass}>
            <span
              className="material-symbols-outlined text-title-md text-light-on-surface-variant"
              aria-hidden="true"
            >
              auto_awesome
            </span>
            <span className="font-body text-label-md">Texto Inteligente</span>
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-150 ease-out shadow-sm ml-1"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span className="font-body text-label-lg">Novo Lead</span>
          </button>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="Visões do pipeline"
        className="inline-flex self-start items-center gap-1 p-1 rounded-md bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-outline-variant/40"
      >
        {renderTab('geral', 'Pipeline Geral', totalLeads)}
        {renderTab('follow-up', 'Follow-Up', followUpTotal)}
      </div>

      {data && (
        <FilterPanel
          filters={filters}
          brokers={data.brokers}
          origins={data.origins}
          sourcePages={data.sourcePages}
          incomeRanges={data.incomeRanges}
          typologies={data.typologies}
          onChange={setFilters}
        />
      )}

      {(loadError ?? actionError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md bg-light-error-container text-light-on-error-container border border-light-error/30"
        >
          <span className="inline-flex items-center gap-2 font-body text-body-md">
            <span className="material-symbols-outlined text-title-md text-light-error" aria-hidden="true">
              error
            </span>
            {loadError ?? actionError}
          </span>
          {loadError ? (
            <button
              type="button"
              onClick={handleRetry}
              className="px-3 py-1.5 rounded-md bg-light-error text-light-on-error font-body text-label-md hover:opacity-90"
            >
              Tentar novamente
            </button>
          ) : (
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => setActionError(null)}
              className="inline-flex items-center justify-center w-8 h-8 rounded-full hover:bg-light-error/10"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                close
              </span>
            </button>
          )}
        </div>
      )}

      {isLoading && !data ? (
        <div className="flex items-center justify-center gap-2 py-16 text-light-on-surface-variant font-body text-body-md">
          <span className="material-symbols-outlined text-title-lg animate-spin" aria-hidden="true">
            progress_activity
          </span>
          Carregando pipeline...
        </div>
      ) : (
        data && (
          <>
            <div className="flex flex-col gap-2">
              <p className="font-body text-body-sm text-light-on-surface-variant px-1">
                Arraste os cards entre as {stages.length} etapas ou use a barra para navegar.
              </p>
              <div className="flex items-center p-2.5 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm">
                <input
                  type="range"
                  min={0}
                  max={SLIDER_MAX}
                  value={scrollProgress}
                  onChange={(event) => handleSliderChange(Number(event.target.value))}
                  aria-label={`Barra de rolagem horizontal das ${stages.length} etapas`}
                  className="w-full h-2.5 rounded-full bg-light-surface-container-high appearance-none cursor-pointer accent-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/40"
                />
              </div>
            </div>

            <section
              ref={boardRef}
              onScroll={handleBoardScroll}
              aria-label="Etapas do Pipeline"
              className="flex gap-4 overflow-x-auto pb-4 items-start"
            >
              {visibleStages.map((stage) => {
                const stageLeads = leadsByStage.get(stage.id) ?? []
                return (
                  <StageColumn
                    key={stage.id}
                    stage={stage}
                    stages={stages}
                    leads={stageLeads}
                    count={isFiltering ? stageLeads.length : stage.total}
                    busyLeadIds={busyLeadIds}
                    brokersById={lookups.brokersById}
                    originsById={lookups.originsById}
                    incomeRangesById={lookups.incomeRangesById}
                    onMove={(lead, toStageId) => void handleMove(lead, toStageId)}
                    onDelete={(lead) => void handleDelete(lead)}
                    onDropLead={handleDropLead}
                  />
                )
              })}
            </section>
          </>
        )
      )}
    </main>
  )
}

export default PipelinePage
