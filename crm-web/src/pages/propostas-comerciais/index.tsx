import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import CaixaSettingsDialog from '@/components/proposal/caixa-settings-dialog'
import ProposalCard from '@/components/proposal/proposal-card'
import ProposalDetailsDialog from '@/components/proposal/proposal-details-dialog'
import {
  filterSelectClass,
  glassPanelClass,
  primaryButtonClass,
  searchInputClass,
  secondaryButtonClass,
} from '@/components/proposal/proposal-styles'
import { LoadErrorBanner } from '@/components/settings/load-state'
import StatusMessage, { type StatusFeedback } from '@/components/settings/status-message'
import {
  deleteProposal,
  fetchProposalLookups,
  fetchProposals,
  type ProposalLookups,
} from '@/services/proposal.service'
import { isBrokerUser } from '@/services/session.service'
import type { Proposal, ProposalTable } from '@/types/proposal'
import { brokerDisplayName, matchesSearch, TABLE_LABEL, TABLE_OPTIONS } from '@/utils/proposal'
import { CardGridSkeleton } from '@/components/ui/skeleton'

const ALL = 'all'
const NEW_PROPOSAL_PATH = '/propostas-comerciais/nova'

function PropostasComerciaisPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [proposals, setProposals] = useState<Proposal[] | null>(null)
  const [lookups, setLookups] = useState<ProposalLookups | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [brokerFilter, setBrokerFilter] = useState(ALL)
  // Corretor: só as propostas dele (a API já filtra), sem filtro de corretor nem parâmetros Caixa.
  const isBrokerView = isBrokerUser()
  const [tableFilter, setTableFilter] = useState<ProposalTable | typeof ALL>(ALL)
  const [selected, setSelected] = useState<Proposal | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  // O montador volta para cá com a mensagem de sucesso no estado da navegação.
  const [feedback, setFeedback] = useState<StatusFeedback | null>(
    () => (location.state as { feedback?: StatusFeedback } | null)?.feedback ?? null,
  )

  useEffect(() => {
    let isCancelled = false
    Promise.all([fetchProposals(), fetchProposalLookups()])
      .then(([loadedProposals, loadedLookups]) => {
        if (isCancelled) return
        setProposals(loadedProposals)
        setLookups(loadedLookups)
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
    setReloadKey((key) => key + 1)
  }, [])

  const closeDetails = useCallback(() => setSelected(null), [])
  const closeSettings = useCallback(() => setIsSettingsOpen(false), [])

  const brokerNames = useMemo(
    () => new Map((lookups?.brokers ?? []).map((broker) => [broker.id, brokerDisplayName(broker.name)])),
    [lookups],
  )

  // O filtro lista só os corretores que têm propostas, como no modelo.
  const brokerOptions = useMemo(() => {
    const ids = new Set((proposals ?? []).map((proposal) => proposal.brokerId))
    return (lookups?.brokers ?? []).filter((broker) => ids.has(broker.id))
  }, [lookups, proposals])

  const filtered = useMemo(
    () =>
      (proposals ?? []).filter(
        (proposal) =>
          (brokerFilter === ALL || proposal.brokerId === brokerFilter) &&
          (tableFilter === ALL || proposal.table === tableFilter) &&
          matchesSearch(proposal, search),
      ),
    [proposals, brokerFilter, tableFilter, search],
  )

  function handleUpdated(updated: Proposal) {
    setProposals((current) => current?.map((item) => (item.id === updated.id ? updated : item)) ?? null)
    setSelected(updated)
  }

  async function handleDelete(proposal: Proposal) {
    if (!window.confirm(`Excluir a proposta de ${proposal.clientName} (${proposal.developmentName})? Esta ação não pode ser desfeita.`)) {
      return
    }
    setDeletingId(proposal.id)
    setFeedback(null)
    try {
      await deleteProposal(proposal.id)
      setProposals((current) => current?.filter((item) => item.id !== proposal.id) ?? null)
      setFeedback({ tone: 'success', text: `Proposta de ${proposal.clientName} excluída.` })
    } catch {
      setFeedback({ tone: 'error', text: 'Não foi possível excluir a proposta. Tente novamente.' })
    } finally {
      setDeletingId(null)
    }
  }

  const isLoading = !proposals || !lookups

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className={`p-5 ${glassPanelClass} flex flex-col xl:flex-row xl:items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-lg bg-light-surface-variant text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">description</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <h1 className="font-headline text-headline-lg text-light-on-surface">Propostas Comerciais</h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Crie propostas personalizadas por cliente com regras Caixa, Direta e Especial sem correção.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!isBrokerView && (
            <button type="button" onClick={() => setIsSettingsOpen(true)} className={secondaryButtonClass}>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">tune</span>
              <span>Parâmetros Caixa (Gerente)</span>
            </button>
          )}
          <button type="button" onClick={() => navigate(NEW_PROPOSAL_PATH)} className={primaryButtonClass}>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">add_circle</span>
            <span>Gerar Nova Proposta</span>
          </button>
        </div>
      </header>

      <section
        aria-label="Filtros de Propostas"
        className={`p-4 ${glassPanelClass} flex flex-col lg:flex-row lg:items-center justify-between gap-3`}
      >
        <div className="relative flex-1 max-w-md">
          <span
            className="material-symbols-outlined text-body-md text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="text"
            aria-label="Buscar propostas"
            placeholder="Buscar por cliente, empreendimento ou unidade..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className={searchInputClass}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!isBrokerView && (
            <label className="flex items-center gap-2">
              <span className="font-body text-body-sm text-light-on-surface-variant">Corretor:</span>
              <select
                value={brokerFilter}
                onChange={(event) => setBrokerFilter(event.target.value)}
                className={filterSelectClass}
              >
                <option value={ALL}>Todos os Corretores</option>
                {brokerOptions.map((broker) => (
                  <option key={broker.id} value={broker.id}>{brokerDisplayName(broker.name)}</option>
                ))}
              </select>
            </label>
          )}

          <label className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 font-body text-body-sm text-light-on-surface-variant">
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">filter_alt</span>
              <span>Tabela:</span>
            </span>
            <select
              value={tableFilter}
              onChange={(event) => setTableFilter(event.target.value as ProposalTable | typeof ALL)}
              className={filterSelectClass}
            >
              <option value={ALL}>Todas as Tabelas</option>
              {TABLE_OPTIONS.map((table) => (
                <option key={table} value={table}>{TABLE_LABEL[table]}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <StatusMessage feedback={feedback} />

      {loadError && <LoadErrorBanner message="Não foi possível carregar as propostas." onRetry={reload} />}
      {isLoading && !loadError && <CardGridSkeleton label="Carregando propostas..." />}

      {!isLoading && filtered.length === 0 && (
        // Estado vazio do modelo corretores/propostas_comerciais_jpaiva_imob_corretor.
        <section
          aria-label="Lista de Propostas"
          className="flex-1 min-h-[340px] p-8 rounded-xl bg-light-surface-container-lowest border-2 border-dashed border-light-outline-variant/60 flex flex-col items-center justify-center text-center gap-4"
        >
          <div className="w-12 h-12 rounded-xl bg-light-surface-variant text-light-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">description</span>
          </div>
          <div className="flex flex-col gap-1 max-w-md">
            <h2 className="font-headline text-title-lg text-light-on-surface">Nenhuma proposta encontrada</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              {proposals.length === 0
                ? 'Você ainda não gerou propostas comerciais. Clique no botão abaixo ou acesse a ficha de um lead.'
                : 'Nenhuma proposta corresponde à busca ou aos filtros selecionados.'}
            </p>
          </div>
          <button type="button" onClick={() => navigate(NEW_PROPOSAL_PATH)} className={primaryButtonClass}>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">add_circle</span>
            <span>Gerar Proposta Agora</span>
          </button>
        </section>
      )}

      {!isLoading && filtered.length > 0 && (
        <section aria-label="Lista de Propostas" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
          {filtered.map((proposal) => (
            <ProposalCard
              key={proposal.id}
              proposal={proposal}
              brokerName={brokerNames.get(proposal.brokerId) ?? proposal.brokerId}
              isBusy={deletingId === proposal.id}
              onView={setSelected}
              onEdit={(item) => navigate(`/propostas-comerciais/${item.id}/editar`)}
              onDelete={(item) => void handleDelete(item)}
            />
          ))}
        </section>
      )}

      {isSettingsOpen && (
        <CaixaSettingsDialog
          onClose={closeSettings}
          onSaved={() => {
            setIsSettingsOpen(false)
            setFeedback({ tone: 'success', text: 'Parâmetros Caixa atualizados. As próximas simulações já usam os novos valores.' })
          }}
        />
      )}

      {selected && lookups && (
        <ProposalDetailsDialog
          proposal={selected}
          brokerName={brokerNames.get(selected.brokerId) ?? selected.brokerId}
          stages={lookups.stages}
          onClose={closeDetails}
          onUpdated={handleUpdated}
        />
      )}
    </main>
  )
}

export default PropostasComerciaisPage
