import { useCallback, useEffect, useMemo, useState } from 'react'
import LaunchCard from '@/components/launch/launch-card'
import LaunchDialog from '@/components/launch/launch-dialog'
import { primaryButtonClass, searchInputClass, statusFilterClass } from '@/components/launch/launch-styles'
import LaunchUnitsDialog from '@/components/launch/launch-units-dialog'
import { LoadErrorBanner } from '@/components/settings/load-state'
import StatusMessage, { type StatusFeedback } from '@/components/settings/status-message'
import { deleteLaunch, fetchLaunches } from '@/services/launch.service'
import type { Launch, LaunchStatus, LaunchUnitSummary } from '@/types/launch'
import { LAUNCH_STATUS_LABEL, LAUNCH_STATUS_OPTIONS, matchesSearch } from '@/utils/launch'
import { CardGridSkeleton } from '@/components/ui/skeleton'

const ALL = 'all'

/** Diálogo aberto: cadastro (`launch` nulo), edição ou espelho de vendas. */
type OpenDialog =
  | { kind: 'form'; launch: Launch | null }
  | { kind: 'units'; launch: Launch }
  | null

/** Destaques primeiro, depois por nome (mesma ordem da API). */
function sortLaunches(launches: Launch[]): Launch[] {
  return [...launches].sort(
    (a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.name.localeCompare(b.name, 'pt-BR'),
  )
}

function LancamentosPage() {
  const [launches, setLaunches] = useState<Launch[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<LaunchStatus | typeof ALL>(ALL)
  const [dialog, setDialog] = useState<OpenDialog>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null)

  useEffect(() => {
    let isCancelled = false
    fetchLaunches()
      .then((loaded) => {
        if (isCancelled) return
        setLaunches(loaded)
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

  const closeDialog = useCallback(() => setDialog(null), [])

  const filtered = useMemo(
    () =>
      (launches ?? []).filter(
        (launch) => (statusFilter === ALL || launch.status === statusFilter) && matchesSearch(launch, search),
      ),
    [launches, search, statusFilter],
  )

  function openForm(launch: Launch | null) {
    setFeedback(null)
    setDialog({ kind: 'form', launch })
  }

  function handleSaved(saved: Launch, isNew: boolean) {
    setDialog(null)
    setLaunches((current) =>
      sortLaunches(isNew ? [...(current ?? []), saved] : (current ?? []).map((item) => (item.id === saved.id ? saved : item))),
    )
    setFeedback({
      tone: 'success',
      text: isNew ? `Lançamento "${saved.name}" cadastrado.` : `Lançamento "${saved.name}" atualizado.`,
    })
  }

  const handleSummaryChange = useCallback((launchId: string, units: LaunchUnitSummary) => {
    setLaunches((current) => current?.map((item) => (item.id === launchId ? { ...item, units } : item)) ?? null)
  }, [])

  async function handleDelete(launch: Launch) {
    const unitsNote = launch.units.total > 0 ? ` As ${launch.units.total} unidades do espelho também serão excluídas.` : ''
    if (!window.confirm(`Excluir o lançamento "${launch.name}"?${unitsNote} Esta ação não pode ser desfeita.`)) return

    setDeletingId(launch.id)
    setFeedback(null)
    try {
      await deleteLaunch(launch.id)
      setLaunches((current) => current?.filter((item) => item.id !== launch.id) ?? null)
      setFeedback({ tone: 'success', text: `Lançamento "${launch.name}" excluído.` })
    } catch {
      setFeedback({ tone: 'error', text: `Não foi possível excluir "${launch.name}". Tente novamente.` })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-headline-md text-light-primary" aria-hidden="true">apartment</span>
            <h1 className="font-headline text-headline-lg text-light-on-surface">Lançamentos Imobiliários</h1>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            Gerencie os empreendimentos em construção, espelho de vendas e inventário de unidades.
          </p>
        </div>

        <button
          type="button"
          disabled={!launches}
          onClick={() => openForm(null)}
          className={`${primaryButtonClass} shrink-0 self-start sm:self-auto`}
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>
          <span>Cadastrar Novo Lançamento</span>
        </button>
      </header>

      <section aria-label="Filtros de lançamentos" className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <span
            className="material-symbols-outlined text-title-md text-light-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            aria-label="Buscar lançamentos"
            placeholder="Buscar por nome, bairro ou cidade..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className={searchInputClass}
          />
        </div>

        <select
          aria-label="Filtrar por status da obra"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as LaunchStatus | typeof ALL)}
          className={statusFilterClass}
        >
          <option value={ALL}>Todos os status</option>
          {LAUNCH_STATUS_OPTIONS.map((status) => (
            <option key={status} value={status}>{LAUNCH_STATUS_LABEL[status]}</option>
          ))}
        </select>
      </section>

      <StatusMessage feedback={feedback} />

      {loadError && <LoadErrorBanner message="Não foi possível carregar os lançamentos." onRetry={reload} />}
      {!launches && !loadError && <CardGridSkeleton label="Carregando lançamentos..." withCover />}

      {launches && filtered.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-16 text-center text-light-on-surface-variant">
          <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">domain_disabled</span>
          <p className="font-body text-body-md">
            {launches.length === 0
              ? 'Nenhum lançamento cadastrado ainda. Use "Cadastrar Novo Lançamento" para começar.'
              : 'Nenhum lançamento corresponde à busca ou ao status selecionado.'}
          </p>
        </div>
      )}

      {filtered.length > 0 && (
        <section aria-label="Empreendimentos" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
          {filtered.map((launch) => (
            <LaunchCard
              key={launch.id}
              launch={launch}
              isBusy={deletingId === launch.id}
              onOpenUnits={(item) => setDialog({ kind: 'units', launch: item })}
              onEdit={openForm}
              onDelete={(item) => void handleDelete(item)}
            />
          ))}
        </section>
      )}

      {dialog?.kind === 'form' && (
        <LaunchDialog launch={dialog.launch} onClose={closeDialog} onSaved={handleSaved} />
      )}
      {dialog?.kind === 'units' && (
        <LaunchUnitsDialog launch={dialog.launch} onClose={closeDialog} onSummaryChange={handleSummaryChange} />
      )}
    </main>
  )
}

export default LancamentosPage
