import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import AppointmentDialog from '@/components/agenda/appointment-dialog'
import { LEADS_CHANGED_EVENT } from '@/components/lead/new-lead-watcher'
import { startLeadAttendance } from '@/services/new-leads.service'
import { ApiError } from '@/services/api'
import SyncSheetDialog from '@/components/import/sync-sheet-dialog'
import DeleteLeadDialog from '@/components/pipeline/delete-lead-dialog'
import FilterPanel from '@/components/pipeline/filter-panel'
import ForwardLeadsDialog, { type ForwardTarget } from '@/components/pipeline/forward-leads-dialog'
import MoveLeadDialog from '@/components/pipeline/move-lead-dialog'
import { BROKER_STAGE_VIEW } from '@/components/pipeline/broker-stages'
import {
  INITIAL_FILTERS,
  filterLeads,
  toBoardQuery,
  type PipelineFilters,
} from '@/components/pipeline/pipeline-filters'
import RouletteDialog from '@/components/pipeline/roulette-dialog'
import StageColumn from '@/components/pipeline/stage-column'
import type { LeadAttribute } from '@/components/pipeline/lead-attribute-drag'
import LeadDetailsDialog from '@/components/storage/lead-details-dialog'
import { fetchStands } from '@/services/agenda.service'
import { getAccess, isBrokerUser, seesAllTeams } from '@/services/session.service'
import { fetchTeams, type Team } from '@/services/team.service'
import {
  appendForwardNote,
  appendMoveNote,
  deleteLead,
  fetchBoardPage,
  fetchPipelineData,
  fetchPoolStageLeads,
  forwardLead,
  forwardLeadToTeam,
  moveLead,
  updateLeadAttribute,
} from '@/services/pipeline.service'
import type { Appointment, Stand } from '@/types/agenda'
import type { Lead, PipelineData } from '@/types/pipeline'
import { formatDateTime } from '@/utils/format'
import { animateLeadMove } from '@/utils/view-transition'
import { brokerDisplayName } from '@/utils/proposal'
import { isPoolLead, POOL_STAGE_ID } from '@/utils/roulette'
import type { StorageLookups } from '@/utils/lead-storage'
import { KanbanSkeleton } from '@/components/ui/skeleton'

type PipelineTab = 'geral' | 'follow-up' | 'encaminhados'

const FOLLOW_UP_STAGE_ID = 'follow-up'
const SLIDER_MAX = 1000
/** Atualização automática do quadro do corretor (além dos avisos do vigia de ofertas). */
const BOARD_REFRESH_MS = 30_000

const headerActionClass =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-150 ease-out'

function applyMove(data: PipelineData, leadId: string, fromStageId: string, toStageId: string): PipelineData {
  return {
    ...data,
    leads: data.leads.map((lead) => (lead.id === leadId ? { ...lead, stageId: toStageId } : lead)),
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

function applyStageTotalDelta(data: PipelineData, stageId: string, delta: number): PipelineData['stages'] {
  return data.stages.map((stage) =>
    stage.id === stageId ? { ...stage, total: Math.max(0, stage.total + delta) } : stage,
  )
}

function PipelinePage() {
  // Corretor vê o "Meu Pipeline": só os leads dele, sem as ações da gerência (roleta, sincronização, excluir).
  const isBrokerView = isBrokerUser()
  const myBrokerId = getAccess()?.brokerId ?? null
  const [data, setData] = useState<PipelineData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [stands, setStands] = useState<Stand[] | null>(null)
  const [schedulingLead, setSchedulingLead] = useState<Lead | null>(null)
  const [deletingLead, setDeletingLead] = useState<Lead | null>(null)
  /** Lead aberto na ficha completa (botão "Lead" do card). */
  const [detailsLead, setDetailsLead] = useState<Lead | null>(null)
  const [forwardingLead, setForwardingLead] = useState<Lead | null>(null)
  // Quem vê todas as equipes também manda os leads de Encaminhar para a equipe de um gerente, que distribui.
  const canForwardToTeam = !isBrokerView && seesAllTeams()
  const [teams, setTeams] = useState<Team[]>([])
  // Mudança de coluna aguardando a observação do modal "Mover Lead".
  const [pendingMove, setPendingMove] = useState<{ lead: Lead; toStageId: string } | null>(null)
  const [isRouletteOpen, setIsRouletteOpen] = useState(false)
  const [isSyncOpen, setIsSyncOpen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [activeTab, setActiveTab] = useState<PipelineTab>('geral')
  const [filters, setFilters] = useState<PipelineFilters>(INITIAL_FILTERS)
  const [busyLeadIds, setBusyLeadIds] = useState<ReadonlySet<string>>(() => new Set())
  const [scrollProgress, setScrollProgress] = useState(0)
  const boardRef = useRef<HTMLElement>(null)

  // Filtros e aba vão para a API: cada coluna traz o total filtrado e só a primeira página de leads.
  const boardQueryKey = JSON.stringify({
    ...toBoardQuery(filters),
    scope: isBrokerView ? (activeTab === 'encaminhados' ? 'forwarded' : 'mine') : undefined,
  })
  const boardQuery = useMemo(() => JSON.parse(boardQueryKey) as Record<string, string | undefined>, [boardQueryKey])
  const [loadingStageIds, setLoadingStageIds] = useState<ReadonlySet<string>>(() => new Set())
  const [poolLeads, setPoolLeads] = useState<Lead[]>([])

  useEffect(() => {
    let isCancelled = false

    fetchPipelineData(boardQuery)
      .then((pipelineData) => {
        if (isCancelled) return
        setData(pipelineData)
        setLoadError(null)
      })
      .catch(() => {
        if (isCancelled) return
        setLoadError('Não foi possível carregar o pipeline. Confirme se a API do CRM (crm-app) está em execução.')
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [reloadKey, boardQuery])

  // Lead novo, oferta vencida ou recusada (vigia do alerta) ou atendimento iniciado: recarrega o quadro.
  useEffect(() => {
    const reload = () => setReloadKey((key) => key + 1)
    window.addEventListener(LEADS_CHANGED_EVENT, reload)
    return () => window.removeEventListener(LEADS_CHANGED_EVENT, reload)
  }, [])

  // Corretor: o quadro também se atualiza sozinho (mudanças feitas por outros, como um lead do histórico oferecido a
  // outro corretor) a cada 30 s e ao voltar para a aba; nunca no meio de uma ação dele.
  const busyLeadIdsRef = useRef(busyLeadIds)
  busyLeadIdsRef.current = busyLeadIds
  useEffect(() => {
    if (!isBrokerView) return
    const refresh = () => {
      if (document.visibilityState !== 'visible' || busyLeadIdsRef.current.size > 0) return
      setReloadKey((key) => key + 1)
    }
    const timer = window.setInterval(refresh, BOARD_REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [isBrokerView])

  const lookups = useMemo(
    () => ({
      brokersById: new Map(data?.brokers.map((item) => [item.id, item])),
      originsById: new Map(data?.origins.map((item) => [item.id, item])),
      incomeRangesById: new Map(data?.incomeRanges.map((item) => [item.id, item])),
      typologiesById: new Map(data?.typologies.map((item) => [item.id, item])),
    }),
    [data],
  )

  // Nomes já resolvidos para a ficha completa do lead (mesma ficha do Armazenamento).
  const detailsLookups = useMemo<StorageLookups | null>(
    () =>
      data && {
        stageNames: new Map(
          data.stages.map((stage) => [stage.id, (isBrokerView && BROKER_STAGE_VIEW[stage.id]?.name) || stage.name]),
        ),
        originNames: new Map(data.origins.map((origin) => [origin.id, origin.name])),
        typologyNames: new Map(data.typologies.map((typology) => [typology.id, typology.name])),
        brokerNames: new Map(data.brokers.map((broker) => [broker.id, broker.name])),
        incomeRangeLabels: new Map(data.incomeRanges.map((range) => [range.id, range.label])),
        sourcePageNames: new Map(data.sourcePages.map((page) => [page.id, page.name])),
      },
    [data, isBrokerView],
  )

  // Corretor: os leads dele no quadro e, em "Lead Recebido", os que a roleta ofereceu a ele e seguem sem corretor
  // (histórico: a API só manda esses); os que ele passou a outro corretor ficam em "Encaminhados por mim".
  const myLeads = useMemo(
    () =>
      isBrokerView
        ? (data?.leads ?? []).filter(
            (lead) => lead.brokerId === myBrokerId || (!lead.brokerId && lead.stageId === POOL_STAGE_ID),
          )
        : (data?.leads ?? []),
    [data, isBrokerView, myBrokerId],
  )
  const forwardedLeads = useMemo(
    () =>
      isBrokerView
        ? (data?.leads ?? []).filter((lead) => lead.forwardedByBrokerId === myBrokerId && lead.brokerId !== myBrokerId)
        : [],
    [data, isBrokerView, myBrokerId],
  )
  const boardLeads = activeTab === 'encaminhados' ? forwardedLeads : myLeads
  const filteredLeads = useMemo(() => filterLeads(boardLeads, filters), [boardLeads, filters])

  const leadsByStage = useMemo(() => {
    const grouped = new Map<string, Lead[]>()
    for (const lead of filteredLeads) {
      const stageLeads = grouped.get(lead.stageId) ?? []
      stageLeads.push(lead)
      grouped.set(lead.stageId, stageLeads)
    }
    for (const stageLeads of grouped.values()) {
      stageLeads.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    }
    return grouped
  }, [filteredLeads])

  const stages = data?.stages ?? []
  // Os totais das etapas vêm da API para a equipe; o corretor conta só os leads dele.
  // Totais vindos da API já com filtros e escopo (o corretor só recebe os leads dele).
  const totalLeads = stages.reduce((sum, stage) => sum + stage.total, 0)
  const followUpTotal = stages.find((stage) => stage.id === FOLLOW_UP_STAGE_ID)?.total ?? 0
  const visibleStages =
    activeTab === 'follow-up'
      ? stages.filter((stage) => stage.id === FOLLOW_UP_STAGE_ID)
      : activeTab === 'encaminhados'
        ? stages.filter((stage) => leadsByStage.has(stage.id))
        : stages
  // Corretor encaminha só para colegas da equipe dele.
  const forwardTargets = useMemo(
    () =>
      isBrokerView
        ? (data?.brokers ?? []).filter(
            (broker) => broker.id !== myBrokerId && broker.managerId && broker.managerId === getAccess()?.teamId,
          )
        : (data?.brokers ?? []),
    [data, isBrokerView, myBrokerId],
  )

  const setLeadBusy = useCallback((leadId: string, isBusy: boolean) => {
    setBusyLeadIds((current) => {
      const next = new Set(current)
      if (isBusy) next.add(leadId)
      else next.delete(leadId)
      return next
    })
  }, [])

  function stageDisplayName(stageId: string): string {
    const stage = data?.stages.find((item) => item.id === stageId)
    const name = (isBrokerView ? BROKER_STAGE_VIEW[stageId]?.name : undefined) ?? stage?.name ?? stageId
    return stage ? `${stage.order}. ${name}` : name
  }

  // Arrastar ou "Mover": abre o modal de observação. Na visão do gerente, entrar ou sair da coluna Encaminhar
  // continua direto (o encaminhamento tem o próprio modal).
  function handleMove(lead: Lead, toStageId: string) {
    if (!data || lead.stageId === toStageId || busyLeadIds.has(lead.id)) return
    // Lead só sai da coluna Encaminhar com corretor associado (a API também recusa).
    if (lead.stageId === POOL_STAGE_ID && !lead.brokerId) {
      setActionError(`Associe um corretor ao lead ${lead.name} (Encaminhar) antes de tirá-lo da coluna Encaminhar.`)
      return
    }
    const touchesPool = lead.stageId === POOL_STAGE_ID || toStageId === POOL_STAGE_ID
    if (!isBrokerView && touchesPool) {
      void performMove(lead, toStageId, '')
      return
    }
    setPendingMove({ lead, toStageId })
  }

  /** Move o lead (otimista, com o cartão deslizando para a coluna nova). `beforeMove` roda na mesma animação. */
  async function performMove(lead: Lead, toStageId: string, note: string, beforeMove?: () => void): Promise<boolean> {
    if (!data) return false
    const fromStage = data.stages.find((stage) => stage.id === lead.stageId)
    const toStage = data.stages.find((stage) => stage.id === toStageId)
    if (!fromStage || !toStage) return false

    // A mudança de etapa sempre fica registrada no lead, com ou sem observação.
    const nextNotes = appendMoveNote(lead.notes, stageDisplayName(fromStage.id), stageDisplayName(toStage.id), note)

    setActionError(null)
    animateLeadMove(lead.id, () => {
      beforeMove?.()
      setLeadBusy(lead.id, true)
      setData((current) => {
        if (!current) return current
        const moved = applyMove(current, lead.id, fromStage.id, toStage.id)
        return {
          ...moved,
          leads: moved.leads.map((item) => (item.id === lead.id ? { ...item, notes: nextNotes } : item)),
        }
      })
    })

    try {
      await moveLead(lead, fromStage, toStage, nextNotes)
      return true
    } catch {
      // O cartão volta deslizando para a coluna de origem.
      animateLeadMove(lead.id, () =>
        setData((current) => {
          if (!current) return current
          const reverted = applyMove(current, lead.id, toStage.id, fromStage.id)
          return {
            ...reverted,
            leads: reverted.leads.map((item) => (item.id === lead.id ? { ...item, notes: lead.notes } : item)),
          }
        }),
      )
      setActionError(`Não foi possível mover o lead ${lead.name}.`)
      return false
    } finally {
      setLeadBusy(lead.id, false)
    }
  }

  function handleDropLead(leadId: string, toStageId: string) {
    const lead = data?.leads.find((item) => item.id === leadId)
    if (lead) {
      handleMove(lead, toStageId)
    }
  }

  /** Corretor puxa um lead do histórico de "Lead Recebido": passa a ser dele e vai para Tentativa de Contato. */
  async function handleStartAttendance(lead: Lead) {
    if (busyLeadIds.has(lead.id)) return
    setActionError(null)
    setLeadBusy(lead.id, true)
    try {
      await startLeadAttendance(lead)
      window.dispatchEvent(new Event(LEADS_CHANGED_EVENT))
    } catch (caught) {
      setActionError(
        caught instanceof ApiError && caught.detail
          ? caught.detail
          : `Não foi possível iniciar o atendimento do lead ${lead.name}.`,
      )
    } finally {
      setLeadBusy(lead.id, false)
    }
  }

  async function handleDelete(lead: Lead) {
    if (!data || busyLeadIds.has(lead.id)) return

    const stage = data.stages.find((item) => item.id === lead.stageId)
    if (!stage) return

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
      await deleteLead(lead)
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

  function setLeadBroker(leadId: string, brokerId: string | null, notes?: string | null) {
    setData((current) =>
      current
        ? {
            ...current,
            leads: current.leads.map((item) =>
              item.id === leadId ? { ...item, brokerId, ...(notes === undefined ? {} : { notes }) } : item,
            ),
          }
        : current,
    )
  }

  useEffect(() => {
    if (!canForwardToTeam) return
    let isCancelled = false
    fetchTeams()
      .then((loaded) => {
        if (!isCancelled) setTeams(loaded)
      })
      .catch(() => undefined) // sem a lista, encaminha só para corretores
    return () => {
      isCancelled = true
    }
  }, [canForwardToTeam])

  /** Encaminha para um corretor ou para a equipe de um gerente; devolve `true` se todos foram gravados. */
  async function handleForward(leads: Lead[], target: ForwardTarget, note: string): Promise<boolean> {
    const isSaved = await (target.kind === 'team'
      ? handleForwardToTeam(leads, target.id, note)
      : handleForwardLeads(leads, target.id, note))
    // O quadro do regional só tem os leads dele: o que foi para uma equipe sai, e os totais mudam.
    if (getAccess()?.role === 'gerente-regional') setReloadKey((key) => key + 1)
    return isSaved
  }

  /**
   * Manda leads de Encaminhar para a equipe de um gerente (fica sem corretor, o gerente distribui). Devolve `true` se
   * todos foram gravados.
   */
  async function handleForwardToTeam(leads: Lead[], managerId: string, note: string): Promise<boolean> {
    const team = teams.find((item) => item.id === managerId)
    if (!team) return false
    const teamLabel = `equipe de ${brokerDisplayName(team.name)}`
    const targets = leads.filter((lead) => lead.managerId !== managerId && !busyLeadIds.has(lead.id))
    setActionError(null)
    setActionSuccess(null)
    if (targets.length === 0) {
      setActionSuccess(`Os leads selecionados já estão na ${teamLabel}.`)
      return true
    }

    const hasNote = note.trim() !== ''
    for (const lead of targets) setLeadBusy(lead.id, true)
    const results = await Promise.allSettled(
      targets.map((lead) =>
        forwardLeadToTeam(lead, managerId, hasNote ? appendForwardNote(lead.notes, teamLabel, note) : undefined),
      ),
    )
    const savedById = new Map<string, Lead>()
    const failed: Lead[] = []
    targets.forEach((lead, index) => {
      const result = results[index]
      if (result.status === 'fulfilled') savedById.set(lead.id, result.value)
      else failed.push(lead)
    })
    for (const lead of targets) setLeadBusy(lead.id, false)

    if (savedById.size > 0) {
      setData(
        (current) =>
          current && {
            ...current,
            leads: current.leads.map((lead) => (savedById.has(lead.id) ? { ...lead, ...savedById.get(lead.id) } : lead)),
          },
      )
      const saved = targets.filter((lead) => savedById.has(lead.id))
      setActionSuccess(
        saved.length === 1
          ? `Lead ${saved[0].name} enviado para a ${teamLabel}.`
          : `${saved.length} leads enviados para a ${teamLabel}.`,
      )
    }
    if (failed.length > 0) {
      setActionError(
        `Não foi possível enviar ${failed.length === 1 ? 'o lead' : `${failed.length} leads`} para a ${teamLabel}: ${failed.map((lead) => lead.name).join(', ')}.`,
      )
    }
    return failed.length === 0
  }

  /**
   * Encaminha um ou vários leads (cartão ou "Encaminhar em massa") para um corretor; devolve `true` se todos foram
   * gravados.
   */
  async function handleForwardLeads(leads: Lead[], toBrokerId: string, note: string): Promise<boolean> {
    const toBroker = lookups.brokersById.get(toBrokerId)
    if (!toBroker) return false

    const brokerName = brokerDisplayName(toBroker.name)
    const targets = leads.filter((lead) => lead.brokerId !== toBrokerId && !busyLeadIds.has(lead.id))
    setActionError(null)
    setActionSuccess(null)
    if (targets.length === 0) {
      setActionSuccess(`Os leads selecionados já estão com ${brokerName}.`)
      return true
    }

    // Com observação, cada lead recebe o registro no fim das suas próprias notas.
    const hasNote = note.trim() !== ''
    const nextNotes = new Map(
      targets.map((lead) => [lead.id, hasNote ? appendForwardNote(lead.notes, brokerName, note) : undefined]),
    )

    for (const lead of targets) {
      setLeadBusy(lead.id, true)
      setLeadBroker(lead.id, toBrokerId, nextNotes.get(lead.id))
    }

    const results = await Promise.allSettled(
      targets.map((lead) => forwardLead(lead, toBrokerId, nextNotes.get(lead.id))),
    )
    const failed = targets.filter((_, index) => results[index].status === 'rejected')

    for (const lead of failed) {
      setLeadBroker(lead.id, lead.brokerId, hasNote ? (lead.notes ?? null) : undefined)
    }
    for (const lead of targets) {
      setLeadBusy(lead.id, false)
    }

    const savedCount = targets.length - failed.length
    if (savedCount > 0) {
      const saved = targets.filter((lead) => !failed.includes(lead))
      if (isBrokerView && myBrokerId) {
        // O lead sai do quadro do corretor e passa para "Encaminhados por mim".
        const savedIds = new Set(saved.map((lead) => lead.id))
        setData(
          (current) =>
            current && {
              ...current,
              leads: current.leads.map((lead) =>
                savedIds.has(lead.id) ? { ...lead, forwardedByBrokerId: myBrokerId } : lead,
              ),
            },
        )
      }
      setActionSuccess(
        savedCount === 1
          ? `Lead ${saved[0].name} encaminhado para ${brokerName}.`
          : `${savedCount} leads encaminhados para ${brokerName}.`,
      )
    }
    if (failed.length > 0) {
      setActionError(
        `Não foi possível encaminhar ${failed.length === 1 ? 'o lead' : `${failed.length} leads`}: ${failed.map((lead) => lead.name).join(', ')}.`,
      )
    }
    return failed.length === 0
  }

  /** Temperatura ou consciência trocada no cartão (otimista: volta ao valor anterior se a API recusar). */
  async function handleChangeAttribute(lead: Lead, attribute: LeadAttribute) {
    const patchLead = (value: Partial<Lead>) =>
      setData((current) =>
        current
          ? { ...current, leads: current.leads.map((item) => (item.id === lead.id ? { ...item, ...value } : item)) }
          : current,
      )
    setActionError(null)
    patchLead({ [attribute.kind]: attribute.value })
    try {
      await updateLeadAttribute(lead, attribute)
    } catch {
      patchLead({ temperature: lead.temperature, awareness: lead.awareness })
      setActionError(`Não foi possível atualizar o lead ${lead.name}.`)
    }
  }

  async function handleSchedule(lead: Lead) {
    setActionError(null)
    setActionSuccess(null)
    if (!stands) {
      try {
        setStands(await fetchStands())
      } catch {
        setActionError('Não foi possível carregar os stands da agenda. Tente novamente.')
        return
      }
    }
    setSchedulingLead(lead)
  }

  function handleScheduled(appointment: Appointment) {
    setSchedulingLead(null)
    setActionSuccess(`Agendamento criado para ${appointment.leadName} em ${formatDateTime(appointment.scheduledAt)}.`)
  }

  /** Rolagem infinita: próxima página da coluna (leads já carregados não se repetem). */
  async function handleLoadMore(stageId: string) {
    if (!data || loadingStageIds.has(stageId)) return
    const loaded = data.leads.filter((lead) => lead.stageId === stageId).length
    setLoadingStageIds((current) => new Set(current).add(stageId))
    try {
      const page = await fetchBoardPage(stageId, loaded, boardQuery)
      setData((current) => {
        if (!current) return current
        const known = new Set(current.leads.map((lead) => lead.id))
        return {
          ...current,
          leads: [...current.leads, ...page.leads.filter((lead) => !known.has(lead.id))],
          stages: current.stages.map((stage) => (stage.id === stageId ? { ...stage, total: page.total } : stage)),
        }
      })
    } catch {
      setActionError('Não foi possível carregar mais leads desta coluna. Role de novo para tentar.')
    } finally {
      setLoadingStageIds((current) => {
        const next = new Set(current)
        next.delete(stageId)
        return next
      })
    }
  }

  /** A roleta distribui a fila inteira de Encaminhar, não só a página carregada no quadro. */
  const loadRoulettePool = useCallback(async () => {
    try {
      setPoolLeads((await fetchPoolStageLeads()).filter(isPoolLead))
    } catch {
      setActionError('Não foi possível carregar a fila de Encaminhar para a roleta.')
    }
  }, [])

  function openRoulette() {
    setPoolLeads([])
    setIsRouletteOpen(true)
    void loadRoulettePool()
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
    setScrollProgress(maxScroll > 0 ? Math.round((board.scrollLeft / maxScroll) * SLIDER_MAX) : 0)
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

  function scrollBoardBy(offset: number) {
    boardRef.current?.scrollBy({ left: offset, behavior: 'smooth' })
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
    <main className={`relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col ${isBrokerView ? 'gap-5' : 'gap-4'}`}>
      <header
        className={
          isBrokerView
            ? 'flex flex-col sm:flex-row sm:items-center justify-between gap-4'
            : 'flex flex-col xl:flex-row xl:items-center justify-between gap-3'
        }
      >
        <div className="flex items-center gap-3">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            {isBrokerView ? 'Meu Pipeline' : 'Pipeline'}
          </h1>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container shrink-0">
            <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
            <span className="font-body text-label-md">Sincronizado em Tempo Real</span>
          </span>
        </div>

        <div className="inline-flex flex-wrap items-center p-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 shadow-sm gap-1 shrink-0">
          {!isBrokerView && (
            <>
              <button
                type="button"
                className={headerActionClass}
                aria-haspopup="dialog"
                disabled={!data}
                onClick={openRoulette}
              >
                <span className="material-symbols-outlined text-title-md text-accent" aria-hidden="true">
                  casino
                </span>
                <span className="font-body text-label-md">Roleta do Dia</span>
              </button>
              <span aria-hidden="true" className="h-5 w-px bg-light-outline-variant/40" />
            </>
          )}
          {/* O corretor também sincroniza a planilha da equipe (sem configurá-la) e cola texto (os leads ficam com ele). */}
          <button
            type="button"
            className={headerActionClass}
            aria-haspopup="dialog"
            onClick={() => setIsSyncOpen(true)}
          >
            <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
              sync
            </span>
            <span className="font-body text-label-md">Sincronizar Meta</span>
          </button>
          <span aria-hidden="true" className="h-5 w-px bg-light-outline-variant/40" />
          <Link to="/importar?aba=texto" className={headerActionClass}>
            <span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">
              auto_awesome
            </span>
            <span className="font-body text-label-md">Texto Inteligente</span>
          </Link>
          <Link
            to="/leads/novo"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 ml-1 rounded-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-150 ease-out shadow-sm"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span className="font-body text-label-lg">Novo Lead</span>
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Visões do pipeline"
          className="inline-flex self-start items-center gap-1 p-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/40"
        >
          {renderTab('geral', isBrokerView ? 'Meu Pipeline' : 'Pipeline Geral', totalLeads)}
          {renderTab('follow-up', 'Follow-Up', followUpTotal)}
          {isBrokerView && renderTab('encaminhados', 'Encaminhados por mim', forwardedLeads.length)}
        </div>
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
          isBrokerView={isBrokerView}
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

      {actionSuccess && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md bg-success-container text-on-success-container border border-success/30"
        >
          <span className="inline-flex items-center gap-2 font-body text-body-md">
            <span className="material-symbols-outlined text-title-md text-success" aria-hidden="true">
              event_available
            </span>
            {actionSuccess}
          </span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setActionSuccess(null)}
            className="inline-flex items-center justify-center w-8 h-8 rounded-full hover:bg-success/10"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {isLoading && !data ? (
        <KanbanSkeleton />
      ) : (
        data && (
          <>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Barra de Rolagem do Pipeline ({stages.length} Etapas)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => scrollBoardBy(-340)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 text-light-on-surface font-body text-label-md hover:bg-light-surface-variant transition-colors"
                  >
                    <span>← Rolar Esquerda</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollBoardBy(340)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 text-light-on-surface font-body text-label-md hover:bg-light-surface-variant transition-colors"
                  >
                    <span>Rolar Direita →</span>
                  </button>
                </div>
              </div>
              <div className="flex items-center p-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-sm">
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
                    count={stage.total}
                    hasMore={stageLeads.length < stage.total}
                    isLoadingMore={loadingStageIds.has(stage.id)}
                    onLoadMore={() => void handleLoadMore(stage.id)}
                    busyLeadIds={busyLeadIds}
                    brokers={data.brokers}
                    teams={canForwardToTeam ? teams : undefined}
                    brokersById={lookups.brokersById}
                    originsById={lookups.originsById}
                    incomeRangesById={lookups.incomeRangesById}
                    typologiesById={lookups.typologiesById}
                    onMove={handleMove}
                    onDelete={setDeletingLead}
                    onSchedule={(lead) => void handleSchedule(lead)}
                    onOpenDetails={setDetailsLead}
                    onStartAttendance={(lead) => void handleStartAttendance(lead)}
                    onChangeAttribute={(lead, attribute) => void handleChangeAttribute(lead, attribute)}
                    onForward={setForwardingLead}
                    onBulkForward={handleForward}
                    onDropLead={handleDropLead}
                    isBrokerView={isBrokerView}
                    isReadOnly={activeTab === 'encaminhados'}
                  />
                )
              })}
              {visibleStages.length === 0 && (
                <p className="w-full py-10 text-center font-body text-body-md text-light-on-surface-variant">
                  Você ainda não encaminhou leads para outros corretores.
                </p>
              )}
            </section>
          </>
        )
      )}

      {data && stands && schedulingLead && (
        <AppointmentDialog
          stands={stands}
          brokers={data.brokers}
          leads={data.leads}
          initialLeadId={schedulingLead.id}
          isBrokerView={isBrokerView}
          onClose={() => setSchedulingLead(null)}
          onCreated={handleScheduled}
        />
      )}

      {data && forwardingLead && (
        <ForwardLeadsDialog
          leads={[forwardingLead]}
          brokers={forwardTargets}
          teams={canForwardToTeam ? teams : undefined}
          onClose={() => setForwardingLead(null)}
          onConfirm={async (target, note) => {
            const isDone = await handleForward([forwardingLead], target, note)
            if (isDone) setForwardingLead(null)
            return isDone
          }}
        />
      )}

      {pendingMove && (
        <MoveLeadDialog
          lead={pendingMove.lead}
          fromStageName={stageDisplayName(pendingMove.lead.stageId)}
          toStageName={stageDisplayName(pendingMove.toStageId)}
          onClose={() => setPendingMove(null)}
          onConfirm={(note) =>
            // O modal fecha na mesma animação em que o cartão desliza; uma falha aparece no aviso da página.
            performMove(pendingMove.lead, pendingMove.toStageId, note, () => setPendingMove(null))
          }
        />
      )}

      {isSyncOpen && (
        <SyncSheetDialog
          onClose={() => {
            // Recarrega o quadro para mostrar os leads que a sincronização trouxe.
            setIsSyncOpen(false)
            handleRetry()
          }}
          onManageRoulette={
            isBrokerView
              ? undefined
              : () => {
                  setIsSyncOpen(false)
                  openRoulette()
                }
          }
        />
      )}

      {isRouletteOpen && (
        <RouletteDialog
          poolLeads={poolLeads}
          onClose={() => setIsRouletteOpen(false)}
          onRefreshPool={() => {
            handleRetry()
            void loadRoulettePool()
          }}
        />
      )}

      {detailsLead && detailsLookups && (
        <LeadDetailsDialog
          lead={detailsLead}
          lookups={detailsLookups}
          showPipelineLink={false}
          onClose={() => setDetailsLead(null)}
        />
      )}

      {deletingLead && (
        <DeleteLeadDialog
          lead={deletingLead}
          onClose={() => setDeletingLead(null)}
          onConfirm={() => {
            setDeletingLead(null)
            void handleDelete(deletingLead)
          }}
        />
      )}
    </main>
  )
}

export default PipelinePage
