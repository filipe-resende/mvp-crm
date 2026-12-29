import { useEffect, useMemo, useState } from 'react'
import { seesAllTeams } from '@/services/session.service'
import { createPortal } from 'react-dom'
import { LoadErrorBanner, LoadingState } from '@/components/settings/load-state'
import StatusMessage, { type StatusFeedback } from '@/components/settings/status-message'
import { ApiError } from '@/services/api'
import { fetchRouletteDay, runRouletteJob, saveRouletteDay, type RouletteJobKind } from '@/services/roulette.service'
import { fetchAccounts } from '@/services/settings.service'
import type { Lead } from '@/types/pipeline'
import type { RouletteDay, UserAccount } from '@/types/settings'
import { distributionMessage, getTodayDate, isRouletteRunning, moveItem } from '@/utils/roulette'

// Modal do modelo pages_models/gerencia/roleta_do_dia_jpaiva_imob_gerencia (aberto pelo botão "Roleta do Dia" do
// Pipeline). A mesma roleta também é editada em Configurações › Geral.

interface RouletteDialogProps {
  /** Leads do pool (Encaminhar, sem corretor, de Meta ADS / Lead MVP / Site), calculados pelo Pipeline. */
  poolLeads: Lead[]
  onClose: () => void
  /** Recarrega o pool e o pipeline (também depois de distribuir). */
  onRefreshPool: () => void
}

interface RouletteBroker {
  brokerId: string
  name: string
  email: string | null
  creci: string | null
}

const arrowButtonClass =
  'w-7 h-7 rounded border border-light-outline-variant/60 text-light-on-surface-variant hover:bg-light-surface-container-low disabled:opacity-35 inline-flex items-center justify-center'

function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index])
}

/** Roleta da equipe: corretores ativos. Roleta Geral: só gerentes ativos (o gerente repassa o lead ao corretor). */
function toRouletteBrokers(accounts: UserAccount[], isGeneral: boolean): RouletteBroker[] {
  const role = isGeneral ? 'gerente' : 'corretor'
  return accounts
    .filter((account) => account.role === role && account.status === 'ativo' && account.brokerId)
    .map((account) => ({
      brokerId: account.brokerId ?? '',
      name: account.name,
      email: account.email,
      creci: account.creci,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

function RouletteDialog({ poolLeads, onClose, onRefreshPool }: RouletteDialogProps) {
  const today = getTodayDate()
  const [date, setDate] = useState(today)
  const [brokers, setBrokers] = useState<RouletteBroker[] | null>(null)
  const [day, setDay] = useState<RouletteDay | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [isActive, setIsActive] = useState(true)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  /** Tarefa da roleta rodando em segundo plano na API (a tela e o resto do site seguem livres). */
  const [runningJob, setRunningJob] = useState<RouletteJobKind | null>(null)
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null)
  const isBusy = isSaving || runningJob !== null
  // Gerente regional, diretor e superadmin montam a Roleta Geral: só gerentes (que repassam aos corretores), para os
  // leads sem equipe (do regional).
  const isGeneral = seesAllTeams()
  /** Quem a roleta lista: gerentes na Roleta Geral, corretores na roleta da equipe. */
  const member = isGeneral
    ? { one: 'gerente', many: 'gerentes', title: 'Gerentes' }
    : { one: 'corretor', many: 'corretores', title: 'Corretores' }

  // Corretores ativos e a roleta da data escolhida; trocar a data recarrega a roleta.
  useEffect(() => {
    let isCancelled = false
    Promise.all([fetchAccounts(), fetchRouletteDay(date)])
      .then(([accounts, loadedDay]) => {
        if (isCancelled) return
        const available = toRouletteBrokers(accounts, isGeneral)
        const availableIds = new Set(available.map((broker) => broker.brokerId))
        setBrokers(available)
        setDay(loadedDay)
        setSelected((loadedDay?.brokerIds ?? []).filter((id) => availableIds.has(id)))
        setIsActive(loadedDay?.isActive ?? true)
        setFeedback(null)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false)
      })
    return () => {
      isCancelled = true
    }
  }, [date, reloadKey, isGeneral])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isBusy) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isBusy, onClose])

  const brokersById = useMemo(() => new Map((brokers ?? []).map((broker) => [broker.brokerId, broker])), [brokers])
  const visibleBrokers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR')
    if (!query) return brokers ?? []
    return (brokers ?? []).filter((broker) =>
      [broker.name, broker.email ?? '', broker.creci ?? ''].join(' ').toLocaleLowerCase('pt-BR').includes(query),
    )
  }, [brokers, search])

  const isToday = date === today
  const savedIds = day?.brokerIds ?? []
  const isDirty = !sameOrder(selected, savedIds) || isActive !== (day?.isActive ?? true)
  const isRunning = isRouletteRunning(day)
  const nextLabel = (() => {
    if (!isDirty && isRunning && day) {
      const position = day.nextIndex % savedIds.length
      const name = brokersById.get(savedIds[position] ?? '')?.name ?? `${member.title.slice(0, -1)} indisponível`
      return `${name} (${position + 1}º da fila)`
    }
    const first = selected[0]
    if (first && isActive) return `${brokersById.get(first)?.name ?? first} (1º da fila)`
    return `Nenhum ${member.one} selecionado (leads irão para o pool)`
  })()

  function reload(nextDate: string = date) {
    setIsLoading(true)
    setLoadError(false)
    if (nextDate === date) setReloadKey((key) => key + 1)
    else setDate(nextDate)
  }

  function changeSelection(next: string[]) {
    setFeedback(null)
    setSelected(next)
  }

  function toggleBroker(brokerId: string) {
    changeSelection(selected.includes(brokerId) ? selected.filter((id) => id !== brokerId) : [...selected, brokerId])
  }

  async function handleSave() {
    setIsSaving(true)
    setFeedback(null)
    try {
      const saved = await saveRouletteDay(day, date, selected, isActive)
      setDay(saved)
      setFeedback({
        tone: 'success',
        text: !isActive
          ? 'Roleta salva como pausada — os leads novos ficam no pool.'
          : selected.length > 0
            ? `Roleta do dia salva com ${selected.length} ${member.one}(es).`
            : `Roleta do dia salva sem ${member.many} — distribuição automática pausada.`,
      })
    } catch {
      setFeedback({ tone: 'error', text: 'Não foi possível salvar a roleta. Tente novamente.' })
    } finally {
      setIsSaving(false)
    }
  }

  async function handleJob(kind: RouletteJobKind) {
    if (!isToday) {
      setFeedback({ tone: 'error', text: 'A distribuição usa a roleta de hoje. Volte a data para hoje.' })
      return
    }
    if (isDirty) {
      setFeedback({ tone: 'error', text: 'Há alterações não salvas na roleta. Salve antes de distribuir.' })
      return
    }
    if (!day || !isRunning) {
      setFeedback({
        tone: 'error',
        text: `Salve a roleta de hoje ativa e com ao menos um ${member.one} antes de distribuir.`,
      })
      return
    }
    setRunningJob(kind)
    setFeedback({
      tone: 'info',
      text: 'Distribuindo em segundo plano. Você pode fechar esta janela e continuar usando o CRM.',
    })
    try {
      const job = await runRouletteJob(day.id, kind)
      setFeedback(
        job.status === 'concluido'
          ? { tone: 'success', text: distributionMessage(job.distributed ?? 0, job.waiting ?? 0) }
          : { tone: 'error', text: job.message ?? 'A distribuição falhou. Tente novamente.' },
      )
      onRefreshPool()
      reload()
    } catch (caught) {
      setFeedback({
        tone: 'error',
        text:
          caught instanceof ApiError && caught.detail ? caught.detail : 'A distribuição não começou. Tente novamente.',
      })
    } finally {
      setRunningJob(null)
    }
  }

  // Portal no body (o menu lateral ficaria por cima). A camada externa rola e a interna (min-h-full) centraliza:
  // assim, se o modal for mais alto que a tela, nada é cortado.
  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto bg-dark-surface/40 backdrop-blur-sm">
      <div
        className="min-h-full flex items-center justify-center p-3 sm:p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isBusy) onClose()
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="roleta-title"
          className="relative w-full max-w-5xl rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-2xl p-4 sm:p-5 flex flex-col gap-3"
        >
          <button
            type="button"
            aria-label="Fechar janela"
            disabled={isBusy}
            onClick={onClose}
            className="absolute top-3 right-3 w-8 h-8 rounded-md text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface inline-flex items-center justify-center transition-colors"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>

          {!isLoading && !loadError && !isRunning && (
            <div
              role="alert"
              className="mr-8 rounded-xl bg-warning-container/60 border border-warning/50 px-3.5 py-2.5 flex items-start gap-3 text-on-warning-container"
            >
              <span className="material-symbols-outlined text-title-lg shrink-0 mt-0.5" aria-hidden="true">
                error
              </span>
              <div className="min-w-0 flex flex-col gap-1">
                <p className="font-body text-label-lg font-semibold">
                  {isToday
                    ? 'Nenhuma roleta ativa para hoje — distribuição automática pausada. Cadastre a roleta de hoje.'
                    : `Nenhuma roleta ativa para ${date.split('-').reverse().join('/')} — distribuição automática pausada nesse dia.`}
                </p>
                <p className="font-body text-body-sm leading-snug text-pretty">
                  Enquanto a roleta de hoje não for cadastrada e salva com corretores, os novos leads de Meta ADS, Lead
                  MVP e Site não serão distribuídos automaticamente e ficarão aguardando no pool (coluna Encaminhar)
                  para distribuição manual pelo gerente.
                </p>
              </div>
            </div>
          )}

          <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-2.5 pr-8 border-b border-light-outline-variant/40">
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-light-primary text-light-on-primary inline-flex items-center justify-center shrink-0 shadow-sm">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    autorenew
                  </span>
                </span>
                <h1 id="roleta-title" className="font-headline text-headline-md text-light-on-surface text-balance">
                  {isGeneral ? 'Roleta Geral' : 'Roleta do Dia'} — Distribuição Automática Meta ADS
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-sm font-semibold">
                  <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                    auto_awesome
                  </span>
                  <span>Round-Robin</span>
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant max-w-2xl text-pretty">
                {isGeneral
                  ? 'Escolha os gerentes que receberão os leads do pipeline do regional (sem equipe). Os leads das equipes ficam com a roleta de cada gerente. Cada lead vai para o próximo gerente da fila em rodízio contínuo, passa para a equipe dele e o gerente repassa para um corretor.'
                  : 'Defina diariamente quais corretores receberão os leads novos importados da campanha da Meta ADS (Google Sheets / Webhook). Cada lead importado é atribuído ao próximo corretor da fila em rodízio contínuo.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start lg:self-center">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70">
                <span
                  className="material-symbols-outlined text-body-md text-light-on-surface-variant"
                  aria-hidden="true"
                >
                  calendar_today
                </span>
                <input
                  type="date"
                  value={date}
                  disabled={isBusy}
                  onChange={(event) => {
                    if (event.target.value) reload(event.target.value)
                  }}
                  aria-label="Data da roleta"
                  className="border-0 bg-transparent p-0 font-mono text-body-sm font-medium text-light-on-surface focus:ring-0 tabular-nums"
                />
                {isToday ? (
                  <span className="px-2 py-0.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-sm font-semibold">
                    Hoje
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => reload(today)}
                    className="px-2 py-0.5 rounded-md bg-light-surface-variant text-light-primary font-body text-label-sm font-semibold hover:bg-light-primary hover:text-light-on-primary transition-colors"
                  >
                    Ir para hoje
                  </button>
                )}
              </div>

              <label className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 cursor-pointer">
                <span className="font-body text-label-md font-semibold text-light-on-surface">Roleta Ativa</span>
                <input
                  type="checkbox"
                  checked={isActive}
                  disabled={isBusy || isLoading}
                  onChange={(event) => {
                    setFeedback(null)
                    setIsActive(event.target.checked)
                  }}
                  className="sr-only peer"
                />
                <span
                  aria-hidden="true"
                  className="relative w-10 h-5 rounded-full bg-light-surface-variant peer-checked:bg-light-primary peer-focus-visible:ring-2 peer-focus-visible:ring-light-primary/40 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-light-surface-container-lowest after:transition-transform peer-checked:after:translate-x-5"
                />
              </label>
            </div>
          </header>

          {isLoading && !brokers ? (
            <LoadingState label="Carregando a roleta..." />
          ) : loadError ? (
            <LoadErrorBanner
              message="Não foi possível carregar a roleta e os corretores. Confirme se a API está em execução."
              onRetry={() => reload()}
            />
          ) : (
            <>
              <section
                aria-label="Resumo da roleta"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-stretch"
              >
                <article className="h-full rounded-xl bg-success-container/25 border border-success/45 px-3.5 py-2.5 flex flex-col justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-success shrink-0" aria-hidden="true" />
                    <span className="font-body text-label-sm font-semibold text-on-success-container">
                      Próximo da Fila
                    </span>
                  </div>
                  <p className="font-body text-body-sm font-medium text-light-on-surface leading-snug">{nextLabel}</p>
                </article>

                <article className="h-full rounded-xl bg-light-surface-container-low/70 border border-light-outline-variant/50 px-3.5 py-2.5 flex flex-col justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="material-symbols-outlined text-title-md text-light-on-surface-variant"
                      aria-hidden="true"
                    >
                      groups
                    </span>
                    <span className="font-body text-label-sm font-semibold text-light-on-surface-variant">
                      {member.title} no Rodízio
                    </span>
                  </div>
                  <p className="font-headline text-title-md font-bold text-light-on-surface tabular-nums">
                    {selected.length}{' '}
                    <span className="font-body text-body-sm font-normal text-light-on-surface-variant">
                      de {brokers?.length ?? 0} ativos
                    </span>
                  </p>
                </article>

                <article className="h-full rounded-xl bg-light-surface-container-low/70 border border-light-outline-variant/50 px-3.5 py-2.5 flex flex-col justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                      auto_awesome
                    </span>
                    <span className="font-body text-label-sm font-semibold text-light-on-surface-variant">
                      Distribuídos na Roleta (Dia)
                    </span>
                  </div>
                  <p className="font-headline text-title-md font-bold text-light-on-surface tabular-nums">
                    {day?.distributedCount ?? 0}{' '}
                    <span className="font-body text-body-sm font-normal text-light-on-surface-variant">
                      lead(s) no total
                    </span>
                  </p>
                </article>

                <article className="h-full rounded-xl bg-warning-container/35 border border-warning/45 px-3.5 py-2.5 flex flex-col justify-between gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="material-symbols-outlined text-title-md text-on-warning-container shrink-0"
                        aria-hidden="true"
                      >
                        schedule
                      </span>
                      <span className="font-body text-label-sm font-semibold text-on-warning-container leading-tight">
                        Pool Pendente (Meta ADS / Lead MVP / Site)
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="Atualizar pool pendente"
                      disabled={isBusy}
                      onClick={onRefreshPool}
                      className="w-6 h-6 rounded text-on-warning-container hover:bg-warning-container/60 inline-flex items-center justify-center shrink-0"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        refresh
                      </span>
                    </button>
                  </div>
                  <p className="font-headline text-title-md font-bold text-light-on-surface tabular-nums">
                    {poolLeads.length}{' '}
                    <span className="font-body text-body-sm font-normal text-on-warning-container">sem corretor</span>
                  </p>
                </article>
              </section>

              <section
                aria-label="Configuração dos corretores na roleta"
                className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-stretch"
              >
                <div className="h-full rounded-xl bg-light-surface-container-low/50 border border-light-outline-variant/60 p-3.5 flex flex-col gap-2.5">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-headline text-title-md font-bold text-light-on-surface">
                        1. Selecionar {member.title} do Dia
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-light-surface-variant text-light-on-surface-variant font-body text-label-sm font-medium tabular-nums">
                        {brokers?.length ?? 0} disponíveis
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-body text-label-md">
                      <button
                        type="button"
                        onClick={() =>
                          changeSelection([
                            ...selected,
                            ...(brokers ?? []).map((broker) => broker.brokerId).filter((id) => !selected.includes(id)),
                          ])
                        }
                        className="text-light-primary hover:underline font-semibold"
                      >
                        Marcar Todos
                      </button>
                      <span className="text-light-outline-variant" aria-hidden="true">
                        |
                      </span>
                      <button
                        type="button"
                        onClick={() => changeSelection([])}
                        className="text-light-on-surface-variant hover:text-light-on-surface font-medium"
                      >
                        Limpar
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <span
                      className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder={`Buscar ${member.one} por nome, email ou CRECI...`}
                      aria-label={`Buscar ${member.one}`}
                      className="w-full pl-9 pr-3 py-1.5 rounded-lg border-light-outline-variant/70 bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-light-primary"
                    />
                  </div>

                  <div className="rounded-xl border border-light-outline-variant/50 bg-light-surface-container-lowest p-2.5 flex flex-col gap-2 max-h-[24vh] min-h-32 overflow-y-auto">
                    {visibleBrokers.length === 0 ? (
                      <p className="p-2 font-body text-body-sm text-light-on-surface-variant">
                        {brokers?.length
                          ? `Nenhum ${member.one} encontrado para a busca.`
                          : `Nenhum ${member.one} ativo disponível. Aprove contas de ${member.many} para incluí-los na roleta.`}
                      </p>
                    ) : (
                      visibleBrokers.map((broker) => (
                        <label
                          key={broker.brokerId}
                          className="flex items-center gap-3 p-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/50 hover:border-light-primary/40 cursor-pointer transition-colors"
                        >
                          <input
                            type="checkbox"
                            checked={selected.includes(broker.brokerId)}
                            onChange={() => toggleBroker(broker.brokerId)}
                            className="w-4 h-4 rounded-full border-light-outline-variant text-light-primary focus:ring-light-primary"
                          />
                          <div className="min-w-0 flex flex-col">
                            <span className="font-body text-body-sm font-semibold text-light-on-surface truncate">
                              {broker.name}
                            </span>
                            {broker.creci && (
                              <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                                • CRECI: {broker.creci}
                              </span>
                            )}
                          </div>
                        </label>
                      ))
                    )}
                  </div>
                </div>

                <div className="h-full rounded-xl bg-light-surface-container-low/50 border border-light-outline-variant/60 p-3.5 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/40">
                    <h2 className="font-headline text-title-md font-bold text-light-on-surface tabular-nums">
                      2. Ordem do Rodízio ({selected.length})
                    </h2>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      (Use as setas para definir a ordem da roleta)
                    </span>
                  </div>

                  {selected.length === 0 ? (
                    <div className="flex-1 rounded-xl border border-light-outline-variant/60 bg-light-surface-container-lowest p-4 flex flex-col items-center justify-center text-center gap-2">
                      <span className="w-11 h-11 rounded-full bg-light-surface-variant/70 text-light-on-surface-variant inline-flex items-center justify-center">
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          group
                        </span>
                      </span>
                      <p className="font-headline text-title-md font-semibold text-light-on-surface">
                        Nenhum {member.one} na roleta {isToday ? 'de hoje' : 'deste dia'}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant max-w-md text-pretty leading-relaxed">
                        Marque {member.many} na coluna da esquerda para compor a ordem do rodízio. Sem {member.many}
                        selecionados, os novos leads do Meta ADS ficarão sem atribuição (pool/encaminhar), mantendo o
                        comportamento padrão.
                      </p>
                    </div>
                  ) : (
                    <ol className="flex flex-col gap-2 max-h-[calc(24vh+3.5rem)] overflow-y-auto">
                      {selected.map((brokerId, index) => {
                        const name = brokersById.get(brokerId)?.name ?? brokerId
                        return (
                          <li
                            key={brokerId}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-6 h-6 rounded-full bg-light-primary text-light-on-primary font-mono text-label-sm font-bold inline-flex items-center justify-center shrink-0 tabular-nums">
                                {index + 1}
                              </span>
                              <span className="font-body text-body-sm font-semibold text-light-on-surface truncate">
                                {name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                aria-label={`Mover ${name} para cima`}
                                disabled={index === 0}
                                onClick={() => changeSelection(moveItem(selected, index, -1))}
                                className={arrowButtonClass}
                              >
                                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                                  arrow_upward
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Mover ${name} para baixo`}
                                disabled={index === selected.length - 1}
                                onClick={() => changeSelection(moveItem(selected, index, 1))}
                                className={arrowButtonClass}
                              >
                                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                                  arrow_downward
                                </span>
                              </button>
                            </div>
                          </li>
                        )
                      })}
                    </ol>
                  )}
                </div>
              </section>
            </>
          )}

          <footer className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2.5 border-t border-light-outline-variant/40">
            <div className="flex items-start gap-2 max-w-xl text-light-on-surface">
              <span
                className="material-symbols-outlined text-title-md text-light-on-surface-variant shrink-0 mt-0.5"
                aria-hidden="true"
              >
                info
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant leading-snug text-pretty">
                <strong className="font-semibold text-light-on-surface">Regra de entrega:</strong> Apenas leads NOVOS
                recebem corretor pela roleta. Leads já importados anteriormente ou duplicados nunca são alterados. Ao
                receber o lead, o corretor ganha a notificação pop-up persistente e som de novo lead em seu painel
                automaticamente.
              </p>
            </div>

            <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
              <StatusMessage
                feedback={
                  feedback ??
                  (isDirty && !isLoading ? { tone: 'info', text: 'Alterações na roleta ainda não salvas.' } : null)
                }
              />
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleJob('redistribuir')}
                  disabled={isBusy || isLoading || !isRunning}
                  title="Depois de incluir um corretor na roleta já iniciada: oferece de novo os leads de Encaminhar que ainda não estão com nenhum corretor."
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-light-outline-variant text-light-primary hover:bg-light-surface-container-low font-body text-label-md font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    sync
                  </span>
                  <span>{runningJob === 'redistribuir' ? 'Redistribuindo...' : 'Redistribuir leads'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleJob('distribuir')}
                  disabled={isBusy || isLoading || poolLeads.length === 0}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-warning-container/40 border border-warning/50 text-on-warning-container hover:bg-warning-container/70 font-body text-label-md font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    send
                  </span>
                  <span>{runningJob === 'distribuir' ? 'Distribuindo...' : 'Distribuir leads pendentes agora'}</span>
                  <span className="inline-flex items-center justify-center min-w-6 h-5 px-1.5 rounded-full bg-warning-container text-on-warning-container font-mono text-label-sm font-bold tabular-nums">
                    {poolLeads.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={isBusy || isLoading || loadError}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-light-primary text-light-on-primary font-body text-label-lg font-semibold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {isSaving ? 'progress_activity' : 'save'}
                  </span>
                  <span>{isSaving ? 'Salvando...' : 'Salvar Roleta do Dia'}</span>
                </button>
              </div>
            </div>
          </footer>
        </section>
      </div>
    </div>,
    document.body,
  )
}

export default RouletteDialog
