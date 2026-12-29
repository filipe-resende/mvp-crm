import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { LoadErrorBanner } from '@/components/settings/load-state'
import StatusMessage, { type StatusFeedback } from '@/components/settings/status-message'
import AddMemberDialog from '@/components/team/add-member-dialog'
import InviteCodesPanel from '@/components/team/invite-codes-panel'
import MemberCard from '@/components/team/member-card'
import PendingMemberCard from '@/components/team/pending-member-card'
import { headerButtonClass, surfaceCardClass } from '@/components/team/team-styles'
import { getAccess, getSession, seesAllTeams } from '@/services/session.service'
import { updateAccountStatus } from '@/services/settings.service'
import {
  createInviteCode,
  deleteAccount,
  fetchTeamData,
  revokeInviteCode,
  type TeamData,
} from '@/services/team.service'
import type { InviteCode, UserAccount } from '@/types/settings'
import type { TeamTab } from '@/types/team'
import { isInviteAvailable } from '@/utils/invite-codes'
import {
  getMemberStats,
  isTeamMember,
  matchesManagerFilter,
  matchesMemberSearch,
  NO_MANAGER_FILTER,
  parseTeamTab,
} from '@/utils/team'
import { CardGridSkeleton } from '@/components/ui/skeleton'

const tabBase =
  'inline-flex items-center gap-2 px-3.5 py-2 rounded-sm font-body text-label-md transition-colors'
const tabActive = 'bg-light-primary text-light-on-primary shadow-sm'
const tabIdle = 'text-light-on-surface-variant hover:text-light-on-surface'

function TeamPage() {
  const session = getSession()
  // Corretor só consulta: não cadastra membros, times nem convites (a API também recusa).
  const canManage = getAccess()?.role !== 'corretor'
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = parseTeamTab(searchParams.get('aba'))
  const [data, setData] = useState<TeamData | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [query, setQuery] = useState('')
  const [managerFilter, setManagerFilter] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null)

  useEffect(() => {
    let isCancelled = false
    fetchTeamData()
      .then((loaded) => {
        if (isCancelled) return
        setData(loaded)
        setLoadError(false)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [reloadKey])

  const reload = useCallback(() => {
    setLoadError(false)
    setFeedback(null)
    setReloadKey((key) => key + 1)
  }, [])

  const closeDialog = useCallback(() => setIsDialogOpen(false), [])

  function selectTab(tab: TeamTab) {
    setSearchParams(tab === 'equipe' ? {} : { aba: tab }, { replace: true })
  }

  function replaceAccount(account: UserAccount) {
    setData((current) =>
      current && {
        ...current,
        accounts: current.accounts.map((item) => (item.id === account.id ? account : item)),
      },
    )
  }

  function replaceInviteCode(code: InviteCode) {
    setData((current) =>
      current && {
        ...current,
        inviteCodes: current.inviteCodes.map((item) => (item.id === code.id ? code : item)),
      },
    )
  }

  async function runAction(id: string, action: () => Promise<void>, successText: string, errorText: string) {
    setBusyId(id)
    setFeedback(null)
    try {
      await action()
      setFeedback({ tone: 'success', text: successText })
    } catch {
      setFeedback({ tone: 'error', text: errorText })
    } finally {
      setBusyId(null)
    }
  }

  function handleApprove(account: UserAccount) {
    void runAction(
      account.id,
      async () => replaceAccount(await updateAccountStatus(account.id, 'ativo')),
      `Cadastro de ${account.name} aprovado. O acesso ao CRM foi liberado.`,
      `Não foi possível aprovar o cadastro de ${account.name}.`,
    )
  }

  function handleReject(account: UserAccount) {
    if (!window.confirm(`Reprovar o cadastro de ${account.name}?`)) return
    void runAction(
      account.id,
      async () => replaceAccount(await updateAccountStatus(account.id, 'reprovado')),
      `Cadastro de ${account.name} reprovado.`,
      `Não foi possível reprovar o cadastro de ${account.name}.`,
    )
  }

  function handleToggleSuspension(account: UserAccount) {
    const isSuspending = account.status !== 'suspenso'
    if (isSuspending && !window.confirm(`Suspender o acesso de ${account.name} ao CRM?`)) return
    void runAction(
      account.id,
      async () => replaceAccount(await updateAccountStatus(account.id, isSuspending ? 'suspenso' : 'ativo')),
      isSuspending ? `Acesso de ${account.name} suspenso.` : `Acesso de ${account.name} reativado.`,
      `Não foi possível atualizar o acesso de ${account.name}.`,
    )
  }

  function handleDelete(account: UserAccount) {
    if (!window.confirm(`Excluir definitivamente a conta de ${account.name}? Esta ação não pode ser desfeita.`)) return
    void runAction(
      account.id,
      async () => {
        await deleteAccount(account.id)
        setData((current) =>
          current && { ...current, accounts: current.accounts.filter((item) => item.id !== account.id) },
        )
        if (managerFilter === account.id) setManagerFilter('')
      },
      `Conta de ${account.name} excluída.`,
      `Não foi possível excluir a conta de ${account.name}.`,
    )
  }

  async function handleGenerateCode() {
    if (!data) return
    setIsGenerating(true)
    setFeedback(null)
    try {
      const code = await createInviteCode(data.inviteCodes)
      setData((current) => current && { ...current, inviteCodes: [code, ...current.inviteCodes] })
      selectTab('convites')
      setFeedback({ tone: 'success', text: `Código ${code.code} gerado (até ${code.maxUses} cadastros).` })
    } catch {
      setFeedback({ tone: 'error', text: 'Não foi possível gerar o código de convite.' })
    } finally {
      setIsGenerating(false)
    }
  }

  function handleRevoke(code: InviteCode) {
    if (!window.confirm(`Revogar o código ${code.code}? Novos cadastros com ele serão bloqueados.`)) return
    void runAction(
      code.id,
      async () => replaceInviteCode(await revokeInviteCode(code.id)),
      `Código ${code.code} revogado.`,
      `Não foi possível revogar o código ${code.code}.`,
    )
  }

  function handleMemberCreated(account: UserAccount) {
    setIsDialogOpen(false)
    setManagerFilter('')
    setData(
      (current) =>
        current && {
          ...current,
          accounts: [...current.accounts, account].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
        },
    )
    selectTab('equipe')
    setFeedback({ tone: 'success', text: `Usuário ${account.name} criado com acesso ativo.` })
  }

  const members = useMemo(() => data?.accounts.filter(isTeamMember) ?? [], [data])
  const pendingCount = members.filter((account) => account.status === 'pendente').length
  const activeCount = members.filter((account) => account.status === 'ativo').length
  const availableCodes = data?.inviteCodes.filter(isInviteAvailable).length ?? 0
  // Filtro por gerente: só para quem vê todas as equipes (o gerente já recebe só a dele).
  const managers = seesAllTeams() ? members.filter((account) => account.role === 'gerente') : []
  const hasBrokerWithoutManager = members.some((account) => matchesManagerFilter(account, NO_MANAGER_FILTER))
  const visibleMembers = members.filter(
    (account) =>
      (activeTab === 'equipe' || account.status === 'pendente') &&
      matchesManagerFilter(account, managerFilter) &&
      matchesMemberSearch(account, query),
  )
  // Nome do gerente responsável exibido no cartão de cada corretor.
  const managerNames = useMemo(
    () => new Map((data?.accounts ?? []).map((account) => [account.id, account.name])),
    [data],
  )
  const existingEmails = useMemo(
    () => (data?.accounts.map((account) => account.email).filter((email): email is string => Boolean(email)) ?? []),
    [data],
  )

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-light-on-surface">Gestão de Equipe &amp; Permissões</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Controle de corretores, aprovação de novos cadastros, códigos de convite e metas de vendas.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={!data || isGenerating}
              onClick={() => void handleGenerateCode()}
              className={`${headerButtonClass} bg-accent text-white`}
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">confirmation_number</span>
              <span>{isGenerating ? 'Gerando...' : 'Gerar Código de Convite'}</span>
            </button>
            <button
              type="button"
              disabled={!data}
              onClick={() => setIsDialogOpen(true)}
              className={`${headerButtonClass} bg-light-primary text-light-on-primary`}
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">person_add</span>
              <span>Adicionar Membro Manual</span>
            </button>
          </div>
        )}
      </header>

      <section
        aria-label="Fluxo de cadastro e aprovação"
        className={`p-4 ${surfaceCardClass} flex flex-col lg:flex-row lg:items-center justify-between gap-3`}
      >
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-md bg-light-primary/10 text-light-primary inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">how_to_reg</span>
          </span>
          <div className="flex flex-col gap-0.5">
            <h2 className="font-body text-title-md text-light-on-surface">Fluxo de Cadastro &amp; Aprovação da Equipe</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              <strong>Códigos de Convite:</strong> Novos corretores se cadastram na tela inicial usando um código
              emitido pelo gerente. <strong>Aprovação Obrigatória:</strong> A conta entra como Pendente e só acessa o
              CRM após sua aprovação nesta aba.
            </p>
          </div>
        </div>
        {pendingCount > 0 && (
          <button
            type="button"
            onClick={() => selectTab('pendentes')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-warning-container text-on-warning-container font-body text-label-md font-semibold shrink-0 hover:opacity-90"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">notifications_active</span>
            <span>{pendingCount} cadastro(s) aguardando aprovação!</span>
          </button>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Abas da equipe"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 shadow-sm"
        >
          <button
            type="button"
            aria-pressed={activeTab === 'equipe'}
            onClick={() => selectTab('equipe')}
            className={`${tabBase} ${activeTab === 'equipe' ? tabActive : tabIdle}`}
          >
            <span>Equipe Ativa ({activeCount})</span>
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'pendentes'}
            onClick={() => selectTab('pendentes')}
            className={`${tabBase} ${activeTab === 'pendentes' ? tabActive : tabIdle}`}
          >
            <span>Aguardando Aprovação</span>
            <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-mono text-mono-sm font-semibold tabular-nums">
              {pendingCount}
            </span>
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'convites'}
            onClick={() => selectTab('convites')}
            className={`${tabBase} ${activeTab === 'convites' ? tabActive : tabIdle}`}
          >
            <span>Códigos de Convite ({data?.inviteCodes.length ?? 0})</span>
            <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-mono text-mono-sm">
              {availableCodes} ativos
            </span>
          </button>
        </nav>

        <button
          type="button"
          onClick={reload}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low transition-colors shrink-0"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">refresh</span>
          <span>Atualizar</span>
        </button>
      </div>

      <StatusMessage feedback={feedback} />

      {loadError && <LoadErrorBanner message="Não foi possível carregar a equipe." onRetry={reload} />}

      {!data && !loadError && <CardGridSkeleton label="Carregando equipe..." />}

      {data && activeTab === 'convites' && (
        <InviteCodesPanel codes={data.inviteCodes} busyId={busyId} onRevoke={handleRevoke} />
      )}

      {data && activeTab !== 'convites' && (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative w-full">
              <span
                className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Buscar por nome, e-mail ou CRECI"
                placeholder="Buscar por nome, e-mail ou CRECI..."
                className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant shadow-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </div>
            {managers.length > 0 && (
              <select
                aria-label="Filtrar por gerente"
                value={managerFilter}
                onChange={(event) => setManagerFilter(event.target.value)}
                className="sm:w-72 shrink-0 px-3 py-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 font-body text-body-md text-light-on-surface shadow-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              >
                <option value="">Todos os gerentes</option>
                {managers.map((manager) => (
                  <option key={manager.id} value={manager.id}>{manager.name}</option>
                ))}
                {hasBrokerWithoutManager && <option value={NO_MANAGER_FILTER}>Corretores sem gerente</option>}
              </select>
            )}
          </div>

          <section aria-label="Lista de membros da equipe" className="flex flex-col gap-3">
            {visibleMembers.length === 0 && (
              <p className={`p-6 ${surfaceCardClass} text-center font-body text-body-md text-light-on-surface-variant`}>
                {query.trim() || managerFilter
                  ? 'Nenhum membro encontrado para os filtros.'
                  : activeTab === 'pendentes'
                    ? 'Nenhum cadastro aguardando aprovação.'
                    : 'Nenhum membro cadastrado.'}
              </p>
            )}
            {visibleMembers.map((account) =>
              account.status === 'pendente' ? (
                <PendingMemberCard
                  key={account.id}
                  account={account}
                  isBusy={busyId === account.id}
                  onApprove={handleApprove}
                  onReject={handleReject}
                />
              ) : (
                <MemberCard
                  key={account.id}
                  account={account}
                  stats={getMemberStats(account, data.statsByBroker)}
                  isCurrentUser={session !== null && account.userId === session.id}
                  isBusy={busyId === account.id}
                  onToggleSuspension={handleToggleSuspension}
                  onDelete={handleDelete}
                  managerName={account.managerId ? managerNames.get(account.managerId) : undefined}
                  canManage={canManage}
                />
              ),
            )}
          </section>
        </>
      )}

      {isDialogOpen && (
        <AddMemberDialog existingEmails={existingEmails} onClose={closeDialog} onCreated={handleMemberCreated} />
      )}
    </main>
  )
}

export default TeamPage
