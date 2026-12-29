import { useMemo, useState } from 'react'
import { ApiError } from '@/services/api'
import { seesAllTeams } from '@/services/session.service'
import { runRouletteJob, saveRouletteDay, type RouletteJobKind } from '@/services/roulette.service'
import type { Lead } from '@/types/pipeline'
import type { RouletteDay, UserAccount } from '@/types/settings'
import { distributionMessage, getRouletteLabel, getTodayDate, isRouletteRunning, moveItem } from '@/utils/roulette'
import { cardClass } from './settings-styles'
import StatusMessage, { type StatusFeedback } from './status-message'

interface RouletteBroker {
  brokerId: string
  label: string
}

const kpiClass =
  'p-3.5 rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/50 flex flex-col gap-1'
const columnClass =
  'p-4 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/50 flex flex-col gap-3'
const arrowButtonClass =
  'w-7 h-7 inline-flex items-center justify-center rounded-sm text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface disabled:opacity-40 disabled:hover:bg-transparent'

function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index])
}

interface RouletteSectionProps {
  accounts: UserAccount[]
  day: RouletteDay | null
  poolLeads: Lead[]
  onDayChange: (day: RouletteDay) => void
  /** A distribuição em segundo plano terminou: recarrega a roleta e o pool. */
  onDistributed: () => void
}

function RouletteSection({ accounts, day, poolLeads, onDayChange, onDistributed }: RouletteSectionProps) {
  // Quem vê todas as equipes edita a Roleta Geral: só gerentes (o gerente repassa o lead ao corretor).
  const isGeneral = seesAllTeams()
  const member = isGeneral
    ? { one: 'gerente', many: 'gerentes', title: 'Gerentes' }
    : { one: 'corretor', many: 'corretores', title: 'Corretores' }
  const memberRole = isGeneral ? 'gerente' : 'corretor'
  const available = useMemo<RouletteBroker[]>(
    () =>
      accounts
        .filter((account) => account.role === memberRole && account.status === 'ativo' && account.brokerId)
        .map((account) => ({ brokerId: account.brokerId ?? '', label: getRouletteLabel(account.name) }))
        .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')),
    [accounts, memberRole],
  )
  const labels = useMemo(() => new Map(available.map((broker) => [broker.brokerId, broker.label])), [available])

  const savedIds = day?.brokerIds ?? []
  const [selected, setSelected] = useState<string[]>(() => savedIds.filter((id) => labels.has(id)))
  const [isSaving, setIsSaving] = useState(false)
  const [runningJob, setRunningJob] = useState<RouletteJobKind | null>(null)
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null)

  const isActive = isRouletteRunning(day)
  const isDirty = !sameOrder(selected, savedIds)
  const nextBrokerId = isActive ? savedIds[(day?.nextIndex ?? 0) % savedIds.length] : undefined
  const nextLabel = nextBrokerId ? (labels.get(nextBrokerId) ?? `${member.title.slice(0, -1)} indisponível`) : null

  function toggleBroker(brokerId: string) {
    setFeedback(null)
    setSelected((current) =>
      current.includes(brokerId) ? current.filter((id) => id !== brokerId) : [...current, brokerId],
    )
  }

  function selectAll() {
    setFeedback(null)
    setSelected((current) => [
      ...current,
      ...available.map((broker) => broker.brokerId).filter((id) => !current.includes(id)),
    ])
  }

  function move(index: number, offset: -1 | 1) {
    setSelected((current) => moveItem(current, index, offset))
  }

  async function handleSave() {
    setIsSaving(true)
    setFeedback(null)
    try {
      onDayChange(await saveRouletteDay(day, getTodayDate(), selected))
      setFeedback({
        tone: 'success',
        text:
          selected.length > 0
            ? `Roleta de hoje salva com ${selected.length} ${member.one}(es).`
            : `Roleta de hoje salva sem ${member.many} — distribuição automática pausada.`,
      })
    } catch {
      setFeedback({ tone: 'error', text: 'Não foi possível salvar a roleta. Tente novamente.' })
    } finally {
      setIsSaving(false)
    }
  }

  async function handleJob(kind: RouletteJobKind) {
    if (!day || !isActive) {
      setFeedback({ tone: 'error', text: `Salve a roleta de hoje com ao menos um ${member.one} antes de distribuir.` })
      return
    }
    if (isDirty) {
      setFeedback({ tone: 'error', text: 'Há alterações não salvas na roleta. Salve antes de distribuir.' })
      return
    }
    setRunningJob(kind)
    setFeedback({ tone: 'info', text: 'Distribuindo em segundo plano. Você pode continuar usando o CRM.' })
    try {
      const job = await runRouletteJob(day.id, kind)
      setFeedback(
        job.status === 'concluido'
          ? { tone: 'success', text: distributionMessage(job.distributed ?? 0, job.waiting ?? 0) }
          : { tone: 'error', text: job.message ?? 'A distribuição falhou. Tente novamente.' },
      )
      onDistributed()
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

  return (
    <>
      {!isActive && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-warning-container/60 border border-warning/40 text-on-warning-container flex items-start gap-3"
        >
          <span className="material-symbols-outlined text-title-lg shrink-0 mt-0.5" aria-hidden="true">
            warning
          </span>
          <div className="flex flex-col gap-1">
            <span className="font-body text-title-md font-semibold">
              Nenhuma roleta ativa para hoje — distribuição automática pausada. Cadastre a roleta de hoje.
            </span>
            <p className="font-body text-body-sm text-pretty">
              Enquanto a roleta de hoje não for cadastrada e salva com corretores, os novos leads de Meta ADS, Lead MVP
              e Site não serão distribuídos automaticamente e ficarão aguardando no pool (coluna Encaminhar) para
              distribuição manual pelo gerente.
            </p>
          </div>
        </div>
      )}

      <section className={`${cardClass} flex flex-col gap-4`}>
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Roleta do Dia — Distribuição Automática Meta ADS
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm">
              Round-Robin
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-accent/15 text-light-on-surface font-body text-label-sm">
              Hoje
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full font-body text-label-sm ${isActive ? 'bg-success-container text-on-success-container' : 'bg-light-surface-container-high text-light-on-surface-variant'}`}
            >
              {isActive ? 'Roleta Ativa' : 'Roleta Pausada'}
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
            {isGeneral
              ? 'Escolha os gerentes que receberão os leads do pipeline do regional (sem equipe). Os leads das equipes ficam com a roleta de cada gerente. Cada lead vai para o próximo gerente da fila em rodízio contínuo, passa para a equipe dele e o gerente repassa para um corretor.'
              : 'Defina diariamente quais corretores receberão os leads novos importados da campanha da Meta ADS (Google Sheets / Webhook). Cada lead importado é atribuído ao próximo corretor da fila em rodízio contínuo.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className={kpiClass}>
            <span className="font-body text-label-sm text-light-on-surface-variant">Próximo da Fila</span>
            <span className="font-body text-body-md font-medium text-light-on-surface">
              {nextLabel ?? `Nenhum ${member.one} selecionado`}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {nextLabel
                ? `Posição ${((day?.nextIndex ?? 0) % savedIds.length) + 1} de ${savedIds.length}`
                : '(leads irão para o pool)'}
            </span>
          </div>

          <div className={kpiClass}>
            <span className="font-body text-label-sm text-light-on-surface-variant">{member.title} no Rodízio</span>
            <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {selected.length} de {available.length} ativos
            </span>
          </div>

          <div className={kpiClass}>
            <span className="font-body text-label-sm text-light-on-surface-variant">Distribuídos na Roleta (Dia)</span>
            <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
              {day?.distributedCount ?? 0} lead(s) no total
            </span>
          </div>

          <div className="p-3.5 rounded-md bg-warning-container/40 border border-warning/40 flex flex-col gap-1">
            <span className="font-body text-label-sm text-on-warning-container">
              Pool Pendente (Meta ADS / Lead MVP / Site)
            </span>
            <span className="font-headline text-headline-md text-on-warning-container tabular-nums">
              {poolLeads.length} sem corretor
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={columnClass}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-body text-title-md text-light-on-surface">1. Selecionar {member.title} do Dia</span>
                <span className="px-2 py-0.5 rounded-full bg-light-surface-variant text-light-on-surface-variant font-body text-label-sm tabular-nums">
                  {available.length} disponíveis
                </span>
              </div>
              <div className="flex items-center gap-2 font-body text-label-md">
                <button type="button" onClick={selectAll} className="text-light-primary hover:underline">
                  Marcar Todos
                </button>
                <span className="text-light-outline-variant" aria-hidden="true">
                  |
                </span>
                <button
                  type="button"
                  onClick={() => setSelected([])}
                  className="text-light-on-surface-variant hover:underline"
                >
                  Limpar
                </button>
              </div>
            </div>

            {available.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Nenhum {member.one} ativo disponível. Aprove contas de {member.many} para incluí-los na roleta.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {available.map((broker) => (
                  <label
                    key={broker.brokerId}
                    className="flex items-center gap-2 p-2 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant/50 font-body text-body-sm cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(broker.brokerId)}
                      onChange={() => toggleBroker(broker.brokerId)}
                      className="rounded text-light-primary focus:ring-light-primary"
                    />
                    <span>{broker.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className={`${columnClass} justify-between`}>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-body text-title-md text-light-on-surface">
                  2. Ordem do Rodízio ({selected.length})
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  (Use as setas para definir a ordem da roleta)
                </span>
              </div>

              {selected.length === 0 ? (
                <div className="p-6 rounded-md border border-dashed border-light-outline-variant text-center flex flex-col items-center gap-1.5 bg-light-surface-container-lowest/60">
                  <span
                    className="material-symbols-outlined text-headline-md text-light-on-surface-variant"
                    aria-hidden="true"
                  >
                    casino
                  </span>
                  <span className="font-body text-title-md text-light-on-surface">
                    Nenhum {member.one} na roleta de hoje
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface-variant max-w-md text-pretty">
                    Marque corretores na coluna da esquerda para compor a ordem do rodízio. Sem corretores selecionados,
                    os novos leads do Meta ADS ficarão sem atribuição (pool/encaminhar), mantendo o comportamento
                    padrão.
                  </p>
                </div>
              ) : (
                <ol className="flex flex-col gap-1.5">
                  {selected.map((brokerId, index) => {
                    const label = labels.get(brokerId) ?? brokerId
                    const isNext = !isDirty && brokerId === nextBrokerId
                    return (
                      <li
                        key={brokerId}
                        className="flex items-center gap-2.5 p-2 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant/50 font-body text-body-sm"
                      >
                        <span className="w-6 h-6 rounded-full bg-light-surface-variant text-light-primary font-headline text-label-sm inline-flex items-center justify-center shrink-0 tabular-nums">
                          {index + 1}
                        </span>
                        <span className="flex-1 min-w-0 truncate text-light-on-surface">{label}</span>
                        {isNext && (
                          <span className="px-2 py-0.5 rounded-full bg-accent/15 text-light-on-surface text-label-sm">
                            Próximo
                          </span>
                        )}
                        <button
                          type="button"
                          aria-label={`Subir ${label}`}
                          disabled={index === 0}
                          onClick={() => move(index, -1)}
                          className={arrowButtonClass}
                        >
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                            arrow_upward
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Descer ${label}`}
                          disabled={index === selected.length - 1}
                          onClick={() => move(index, 1)}
                          className={arrowButtonClass}
                        >
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                            arrow_downward
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remover ${label} da roleta`}
                          onClick={() => toggleBroker(brokerId)}
                          className={arrowButtonClass}
                        >
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                            close
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>

            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              <strong>Regra de entrega:</strong> Apenas leads NOVOS recebem corretor pela roleta. Leads já importados
              anteriormente ou duplicados nunca são alterados. Ao receber o lead, o corretor ganha a notificação pop-up
              persistente e som de novo lead em seu painel automaticamente.
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-end gap-3">
          <div className="mr-auto">
            <StatusMessage
              feedback={feedback ?? (isDirty ? { tone: 'info', text: 'Alterações na roleta ainda não salvas.' } : null)}
            />
          </div>
          <button
            type="button"
            onClick={() => void handleJob('redistribuir')}
            disabled={runningJob !== null || !isActive}
            title="Depois de incluir um corretor na roleta já iniciada: oferece de novo os leads de Encaminhar que ainda não estão com nenhum corretor."
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-primary hover:bg-light-surface-container-low font-body text-label-md shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              sync
            </span>
            <span>{runningJob === 'redistribuir' ? 'Redistribuindo...' : 'Redistribuir leads'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleJob('distribuir')}
            disabled={runningJob !== null || poolLeads.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-container-low font-body text-label-md shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span>{runningJob === 'distribuir' ? 'Distribuindo...' : 'Distribuir leads pendentes agora'}</span>
            <span className="px-1.5 py-0.5 rounded-full bg-warning-container text-on-warning-container text-label-sm tabular-nums">
              {poolLeads.length}
            </span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              {isSaving ? 'progress_activity' : 'save'}
            </span>
            <span>{isSaving ? 'Salvando...' : 'Salvar Roleta do Dia'}</span>
          </button>
        </div>
      </section>
    </>
  )
}

export default RouletteSection
