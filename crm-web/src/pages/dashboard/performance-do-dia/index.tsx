import { useEffect, useMemo, useState } from 'react'
import { useDashboardContext } from '@/components/dashboard/dashboard-context'
import { formatCurrency, formatInteger } from '@/components/dashboard/dashboard-format'
import {
  buildQueue,
  formatFullDate,
  isInScope,
  summarizePerformance,
  toSaoPauloDate,
  type PerformanceScope,
  type QueueCategory,
  type QueueEntry,
} from '@/components/dashboard/performance-metrics'
import QueueItemCard from '@/components/dashboard/queue-item-card'
import TeamBrokerFilter from '@/components/dashboard/team-broker-filter'
import {
  fetchPerformanceData,
  registerContact,
  setQueueItemCompletion,
  type PerformanceData,
} from '@/services/performance.service'
import { getAccess, getSession, isBrokerUser } from '@/services/session.service'
import { ListSkeleton } from '@/components/ui/skeleton'
import { brokerIdsInFilter } from '@/utils/team-filter'

const QUEUE_FILTERS: { id: QueueCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'vencida', label: 'Vencidas' },
  { id: 'visita', label: 'Visitas' },
  { id: 'novo', label: 'Leads Novos' },
]

const glassCard =
  'rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-sm'

interface KpiTile {
  title: string
  icon: string
  iconClass: string
  value: string
  caption: string
  valueClass?: string
  alert?: boolean
}

function DashboardPerformancePage() {
  const { data: dashboardData, filter, setFilter } = useDashboardContext()
  const [data, setData] = useState<PerformanceData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set())
  // Corretor: abre em "Toda a Equipe" (a API devolve a fila da equipe dele); "Minha Performance" = o cadastro de
  // corretor dele. Ele só conclui tarefas e registra contatos nos próprios itens.
  const isBrokerView = isBrokerUser()
  const myBrokerId = getAccess()?.brokerId ?? null
  const [localScope, setScope] = useState<PerformanceScope>(() =>
    isBrokerView ? { kind: 'team' } : { kind: 'me' },
  )
  // O corretor escolhido no filtro de equipe/corretor (compartilhado com as outras abas) define o escopo. Todo mundo vê
  // todas as equipes; o corretor começa filtrado nele mesmo ("Minha Performance").
  const scope = useMemo<PerformanceScope>(
    () => (filter.brokerId ? { kind: 'broker', brokerId: filter.brokerId } : localScope),
    [filter.brokerId, localScope],
  )
  const [queueFilter, setQueueFilter] = useState<QueueCategory | 'all'>('all')
  const [now] = useState(() => new Date())

  const today = toSaoPauloDate(now)
  const userRole = getSession()?.role ?? 'Gerente'

  useEffect(() => {
    let isCancelled = false

    fetchPerformanceData()
      .then((performanceData) => {
        if (isCancelled) return
        setData(performanceData)
        setLoadError(null)
      })
      .catch(() => {
        if (isCancelled) return
        setLoadError(
          'Não foi possível carregar a performance do dia. Confirme se a API do CRM (crm-app) está em execução.',
        )
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [reloadKey])

  const brokerNames = useMemo(
    () => Object.fromEntries(dashboardData.brokers.map((broker) => [broker.id, broker.name])),
    [dashboardData.brokers],
  )
  const stageNames = useMemo(
    () => Object.fromEntries(dashboardData.stages.map((stage) => [stage.id, stage.name])),
    [dashboardData.stages],
  )

  // Equipe escolhida: só os itens dos corretores dela (e a fila sem corretor, de "Minha Performance" do gestor).
  const teamData = useMemo(() => {
    const teamBrokerIds = brokerIdsInFilter(dashboardData.brokers, { ...filter, brokerId: '' })
    if (!data || !teamBrokerIds) return data
    const inTeam = (brokerId: string | null) => brokerId === null || teamBrokerIds.has(brokerId)
    return {
      ...data,
      queue: data.queue.filter((item) => inTeam(item.brokerId)),
      interactions: data.interactions.filter((interaction) => inTeam(interaction.brokerId)),
      sales: data.sales.filter((sale) => teamBrokerIds.has(sale.brokerId)),
    }
  }, [data, dashboardData.brokers, filter])

  const scopedItems = useMemo(
    () => (teamData ? teamData.queue.filter((item) => isInScope(item.brokerId, scope)) : []),
    [teamData, scope],
  )
  const queue = useMemo(
    () => buildQueue(scopedItems, today, stageNames),
    [scopedItems, today, stageNames],
  )
  const summary = useMemo(
    () =>
      teamData
        ? summarizePerformance(scopedItems, teamData.interactions, teamData.sales, today, scope)
        : null,
    [teamData, scopedItems, today, scope],
  )

  const visibleQueue =
    queueFilter === 'all' ? queue : queue.filter((entry) => entry.category === queueFilter)
  const doneCount = queue.filter((entry) => entry.isDone).length
  const progress = queue.length > 0 ? Math.round((doneCount / queue.length) * 100) : 0

  const todayShift = data?.dutySchedule.find((shift) => shift.date === today)
  const shiftLabel = todayShift?.brokerIds.length
    ? todayShift.brokerIds.map((id) => brokerNames[id] ?? id).join(', ')
    : 'Sem plantão hoje'

  const isMyScope =
    scope.kind === 'me' || (isBrokerView && scope.kind === 'broker' && scope.brokerId === myBrokerId)
  const scopeLabel = isMyScope
    ? 'Minha Performance'
    : scope.kind === 'team'
      ? 'Toda a Equipe'
      : scope.kind === 'broker'
        ? (brokerNames[scope.brokerId] ?? 'Corretor')
        : 'Corretor'

  function setBusy(itemId: string, isBusy: boolean) {
    setBusyIds((current) => {
      const next = new Set(current)
      if (isBusy) next.add(itemId)
      else next.delete(itemId)
      return next
    })
  }

  function replaceItem(updated: PerformanceData['queue'][number]) {
    setData((current) =>
      current
        ? {
            ...current,
            queue: current.queue.map((item) => (item.id === updated.id ? updated : item)),
          }
        : current,
    )
  }

  async function handleToggleDone(entry: QueueEntry) {
    const previous = entry.item
    const completedAt = previous.completedAt ? null : new Date().toISOString()
    setActionError(null)
    setBusy(previous.id, true)
    replaceItem({ ...previous, completedAt })
    try {
      replaceItem(await setQueueItemCompletion(previous.id, completedAt))
    } catch {
      replaceItem(previous)
      setActionError('Não foi possível atualizar a tarefa. Tente novamente.')
    } finally {
      setBusy(previous.id, false)
    }
  }

  async function handleRegisterContact(entry: QueueEntry) {
    setActionError(null)
    setBusy(entry.item.id, true)
    try {
      const result = await registerContact(entry.item, new Date().toISOString())
      setData((current) =>
        current
          ? {
              ...current,
              queue: current.queue.map((item) =>
                item.id === result.item.id ? result.item : item,
              ),
              interactions: [...current.interactions, result.interaction],
            }
          : current,
      )
    } catch {
      setActionError('Não foi possível registrar o contato. Tente novamente.')
    } finally {
      setBusy(entry.item.id, false)
    }
  }

  function handleRetry() {
    setIsLoading(true)
    setLoadError(null)
    setReloadKey((key) => key + 1)
  }

  const kpis: KpiTile[] = summary
    ? [
        {
          title: 'Leads Trabalhados',
          icon: 'person_search',
          iconClass: 'text-light-primary',
          value: formatInteger(summary.leadsWorked),
          caption: 'no pipeline hoje',
        },
        {
          title: 'Interações / Contatos',
          icon: 'call',
          iconClass: 'text-light-primary',
          value: formatInteger(summary.interactions),
          caption: 'ligações/whats',
        },
        {
          title: 'Visitas Realizadas',
          icon: 'storefront',
          iconClass: 'text-success',
          value: formatInteger(summary.visits),
          caption: 'atendidas em stand',
        },
        {
          title: 'Tarefas Concluídas',
          icon: 'task_alt',
          iconClass: 'text-success',
          value: formatInteger(summary.tasksDone),
          caption: 'finalizadas hoje',
          valueClass: 'text-success',
        },
        {
          title: 'Tarefas Pendentes',
          icon: 'pending_actions',
          iconClass: 'text-light-error',
          value: formatInteger(summary.tasksPending),
          caption: 'hoje e atrasadas',
          valueClass: 'text-light-error',
          alert: true,
        },
        {
          title: 'VGV do Dia',
          icon: 'payments',
          iconClass: 'text-accent',
          value: formatCurrency(summary.salesValue),
          caption: 'fechado hoje',
        },
      ]
    : []

  const modeButton = (isActive: boolean) =>
    `px-3 py-1.5 rounded-sm font-body text-label-md transition-colors ${
      isActive
        ? 'bg-light-primary text-light-on-primary shadow-sm'
        : 'text-light-on-surface-variant hover:text-light-on-surface'
    }`

  return (
    <>
      <section aria-label="Modo de Gestão de Performance" className={`${glassCard} p-4 flex flex-col gap-3`}>
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <h1 className="font-headline text-title-lg text-light-on-surface">
              Modo de Gestão de Performance
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm">
              {userRole}
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Selecione se deseja ver a sua fila diária ou acompanhar a performance de um corretor/toda a equipe.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <span className="font-body text-label-smr text-light-on-surface-variant">
            Visualizar:
          </span>
          <div className="inline-flex items-center gap-1 p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant/40">
            <button
              type="button"
              aria-pressed={isMyScope}
              onClick={() => {
                // Corretor: ele mesmo no filtro; gestor: a fila sem corretor.
                if (isBrokerView && myBrokerId) {
                  setFilter({ ...filter, brokerId: myBrokerId })
                } else {
                  setScope({ kind: 'me' })
                  setFilter({ ...filter, brokerId: '' })
                }
              }}
              className={modeButton(isMyScope)}
            >
              Minha Performance
            </button>
            <button
              type="button"
              aria-pressed={scope.kind === 'team'}
              onClick={() => {
                setScope({ kind: 'team' })
                setFilter({ ...filter, brokerId: '' })
              }}
              className={modeButton(scope.kind === 'team')}
            >
              Toda a Equipe
            </button>
          </div>

          <TeamBrokerFilter
              idPrefix="performance"
              value={filter}
              onChange={(next) => {
                // Sem corretor escolhido, volta para "Toda a Equipe".
                if (!next.brokerId) setScope({ kind: 'team' })
                setFilter(next)
              }}
            brokers={dashboardData.brokers}
          />
        </div>
      </section>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md bg-light-error-container text-light-on-error-container border border-light-error/30"
        >
          <span className="font-body text-body-md">{loadError}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="px-3 py-1.5 rounded-md bg-light-error text-light-on-error font-body text-label-md hover:opacity-90"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {isLoading && !data && (
        <ListSkeleton label="Carregando performance do dia..." />
      )}

      {data && (
        <>
          <section aria-label="Resumo do dia, escala e indicadores" className={`${glassCard} p-5 flex flex-col gap-4`}>
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-light-outline-variant/30">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-md bg-light-primary/10 text-light-primary inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    today
                  </span>
                </span>
                <div className="flex flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-body text-label-smr text-light-primary">
                      Hoje
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Horário Oficial de Brasília • {scopeLabel}
                    </span>
                  </div>
                  <p className="font-headline text-title-lg text-light-on-surface">
                    {formatFullDate(now)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 px-3.5 py-2 rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/35 shrink-0">
                <span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">
                  {todayShift?.brokerIds.length ? 'event_available' : 'event_busy'}
                </span>
                <div className="flex flex-col">
                  <span className="font-body text-label-smr text-light-on-surface-variant">
                    Plantão de Hoje (Escala)
                  </span>
                  <span className="font-body text-body-sm font-medium text-light-on-surface">
                    {shiftLabel}
                  </span>
                </div>
              </div>
            </header>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-stretch">
              {kpis.map((kpi) => (
                <div
                  key={kpi.title}
                  className={`h-full p-3.5 rounded-md border flex flex-col justify-between gap-2 ${
                    kpi.alert
                      ? 'bg-light-error-container/25 border-light-error/30'
                      : 'bg-light-surface-container-low/60 border-light-outline-variant/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <h2
                      className={`font-body text-label-md font-semibold ${
                        kpi.alert ? 'text-light-error' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {kpi.title}
                    </h2>
                    <span className={`material-symbols-outlined text-title-md ${kpi.iconClass}`} aria-hidden="true">
                      {kpi.icon}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={`font-headline text-headline-lg tabular-nums ${kpi.valueClass ?? 'text-light-on-surface'}`}>
                      {kpi.value}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">{kpi.caption}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section aria-label="Progresso do dia" className={`${glassCard} p-4 flex flex-col gap-2.5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-body text-title-md text-light-on-surface tabular-nums">
                Progresso do Dia: {formatInteger(doneCount)} de {formatInteger(queue.length)} concluídos
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-mono text-mono-sm font-semibold tabular-nums">
                {progress}% do dia cumprido
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Progresso do dia"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="w-full h-2.5 rounded-full bg-light-surface-container overflow-hidden"
            >
              <div
                className="h-full rounded-full bg-light-primary transition-[width] duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </section>

          <section aria-label="Fila Única de Atividades do Dia" className={`${glassCard} p-5 flex flex-col gap-4`}>
            <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-light-outline-variant/30">
              <div className="flex flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Fila Única de Atividades do Dia
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-mono text-mono-sm font-semibold tabular-nums">
                    {formatInteger(queue.length)} {queue.length === 1 ? 'item' : 'itens'} na fila
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Ordenada por prioridade e horário: tarefas vencidas, tarefas de hoje, visitas no
                  Stand e leads pendentes.
                </p>
              </div>

              <div className="inline-flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar fila">
                {QUEUE_FILTERS.map((filter) => {
                  const isActive = queueFilter === filter.id
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setQueueFilter(filter.id)}
                      className={`px-3 py-1.5 rounded-full font-body text-label-md transition-colors ${
                        isActive
                          ? 'bg-light-primary text-light-on-primary shadow-sm'
                          : 'bg-light-surface-container text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      {filter.label}
                    </button>
                  )
                })}
              </div>
            </header>

            {actionError && (
              <p role="alert" className="px-3 py-2 rounded-md bg-light-error-container text-light-on-error-container font-body text-body-sm">
                {actionError}
              </p>
            )}

            {visibleQueue.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {visibleQueue.map((entry) => (
                  <QueueItemCard
                    key={entry.item.id}
                    entry={entry}
                    isBusy={busyIds.has(entry.item.id)}
                    ownerName={
                      isBrokerView && entry.item.brokerId !== myBrokerId
                        ? (brokerNames[entry.item.brokerId ?? ''] ?? 'Outro corretor')
                        : undefined
                    }
                    onToggleDone={handleToggleDone}
                    onRegisterContact={handleRegisterContact}
                  />
                ))}
              </div>
            ) : (
              <p className="py-8 text-center font-body text-body-md text-light-on-surface-variant">
                Nenhuma atividade na fila para este filtro.
              </p>
            )}
          </section>
        </>
      )}
    </>
  )
}

export default DashboardPerformancePage
