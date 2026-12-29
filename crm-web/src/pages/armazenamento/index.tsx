import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import SyncSheetDialog from '@/components/import/sync-sheet-dialog'
import { AWARENESS_OPTIONS, TEMPERATURE_OPTIONS } from '@/components/lead/lead-form'
import RouletteDialog from '@/components/pipeline/roulette-dialog'
import { LoadErrorBanner } from '@/components/settings/load-state'
import LeadDetailsDialog from '@/components/storage/lead-details-dialog'
import LeadsTableBlock from '@/components/storage/leads-table-block'
import ReceivedSheetsCard from '@/components/storage/received-sheets-card'
import SheetTitle from '@/components/storage/sheet-title'
import {
  filterFieldClass,
  filterLabelClass,
  headerButtonClass,
  panelClass,
  primaryHeaderButtonClass,
} from '@/components/storage/storage-styles'
import { ApiError } from '@/services/api'
import { deleteLead, fetchAllLeadsData } from '@/services/pipeline.service'
import { fetchTeamSheets, deleteSheetLeads } from '@/services/settings.service'
import type { TeamSheetSummary } from '@/types/settings'
import type { Lead, PipelineData, Temperature } from '@/types/pipeline'
import { downloadCsv } from '@/utils/download'
import {
  buildLeadsCsv,
  EMPTY_FILTERS,
  filterLeads,
  hasActiveFilter,
  NO_BROKER,
  NO_SHEET,
  regionOptions,
  sortByEntryDesc,
  type StorageFilters,
  type StorageLookups,
} from '@/utils/lead-storage'
import { brokerDisplayName } from '@/utils/proposal'
import { BROKER_STAGE_VIEW } from '@/components/pipeline/broker-stages'
import { getAccess, isBrokerUser, seesAllTeams } from '@/services/session.service'
import { isPoolLead } from '@/utils/roulette'
import { TableSkeleton } from '@/components/ui/skeleton'

function ArmazenamentoPage() {
  const navigate = useNavigate()
  // Corretor: só os leads dele (sem os que já encaminhou), sem a coluna/filtro de corretor e sem a sincronização
  // da planilha (configuração da gerência).
  const isBrokerView = isBrokerUser()
  const myBrokerId = getAccess()?.brokerId ?? null
  const [data, setData] = useState<PipelineData | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [filters, setFilters] = useState<StorageFilters>(EMPTY_FILTERS)
  // Muda a cada filtro: os blocos voltam a mostrar só os primeiros leads.
  const [filtersVersion, setFiltersVersion] = useState(0)
  const [selected, setSelected] = useState<Lead | null>(null)
  const [isSyncOpen, setIsSyncOpen] = useState(false)
  const [isRouletteOpen, setIsRouletteOpen] = useState(false)
  // Nome da planilha do Meta Ads de cada equipe, acima da tabela (falha aqui não impede a tela: o título some).
  const [sheets, setSheets] = useState<TeamSheetSummary[] | null>(null)
  const [sheetsKey, setSheetsKey] = useState(0)
  const [deletingSheetId, setDeletingSheetId] = useState<string | null>(null)
  const [sheetNotice, setSheetNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [deletingLeadId, setDeletingLeadId] = useState<string | null>(null)

  useEffect(() => {
    let isCancelled = false
    fetchAllLeadsData()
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

  useEffect(() => {
    let isCancelled = false
    fetchTeamSheets()
      .then((loaded) => {
        if (!isCancelled) setSheets(loaded)
      })
      .catch(() => {
        if (!isCancelled) setSheets(null)
      })
    return () => {
      isCancelled = true
    }
  }, [reloadKey, sheetsKey])

  const reload = useCallback(() => {
    setLoadError(false)
    setData(null)
    setReloadKey((key) => key + 1)
  }, [])

  // Planilha adicionada pelo cartão de compartilhadas: a lista de planilhas muda; os leads chegam no próximo ciclo.
  const handleSheetLinked = useCallback(() => setSheetsKey((key) => key + 1), [])

  const handleDeleteSheetLeads = useCallback(
    async (sheet: TeamSheetSummary) => {
      const name = sheet.sheetTitle ?? 'Planilha configurada'
      const leads = sheet.leadCount === 1 ? '1 lead importado' : `${sheet.leadCount} leads importados`
      if (
        !window.confirm(
          `Apagar ${leads} (planilha "${name}")? Os leads saem do funil, com agendamentos e histórico. ` +
            'A planilha continua conectada: só os leads novos dela vão entrar. Esta ação não pode ser desfeita.',
        )
      )
        return
      setDeletingSheetId(sheet.sheetId)
      setSheetNotice(null)
      try {
        const deleted = await deleteSheetLeads(sheet.sheetId)
        setSheetNotice({
          tone: 'success',
          text: `${deleted === 1 ? '1 lead apagado' : `${deleted} leads apagados`} da planilha "${name}". Ela continua conectada: os leads novos entram automaticamente.`,
        })
        reload()
      } catch (error) {
        setSheetNotice({
          tone: 'error',
          text: error instanceof ApiError && error.detail ? error.detail : 'Não foi possível apagar os leads da planilha. Tente novamente.',
        })
      } finally {
        setDeletingSheetId(null)
      }
    },
    [reload],
  )

  // Excluir um lead pela coluna Ações: some da tabela sem recarregar a tela (os blocos mantêm o "Ver mais").
  const handleDeleteLead = useCallback(async (lead: Lead) => {
    if (!window.confirm(`Excluir o lead "${lead.name}"? Ele sai do funil, com agendamentos e histórico. Esta ação não pode ser desfeita.`))
      return
    setDeletingLeadId(lead.id)
    setSheetNotice(null)
    try {
      await deleteLead(lead)
      setData((current) => current && { ...current, leads: current.leads.filter((item) => item.id !== lead.id) })
      setSelected((current) => (current?.id === lead.id ? null : current))
      if (lead.sourceSheetId) setSheetsKey((key) => key + 1) // contagem de leads da planilha
      setSheetNotice({ tone: 'success', text: `Lead "${lead.name}" excluído.` })
    } catch (error) {
      setSheetNotice({
        tone: 'error',
        text: error instanceof ApiError && error.detail ? error.detail : `Não foi possível excluir o lead ${lead.name}.`,
      })
    } finally {
      setDeletingLeadId(null)
    }
  }, [])

  const closeDetails = useCallback(() => setSelected(null), [])
  const closeSync = useCallback(() => {
    setIsSyncOpen(false)
    setSheetsKey((key) => key + 1) // a sincronização pode ter gravado o nome da planilha
  }, [])
  const openRouletteFromSync = useCallback(() => {
    setIsSyncOpen(false)
    setIsRouletteOpen(true)
  }, [])

  const lookups = useMemo<StorageLookups | null>(
    () =>
      data && {
        stageNames: new Map(
          data.stages.map((stage) => [
            stage.id,
            (isBrokerView && BROKER_STAGE_VIEW[stage.id]?.name) || stage.name,
          ]),
        ),
        originNames: new Map(data.origins.map((origin) => [origin.id, origin.name])),
        typologyNames: new Map(data.typologies.map((typology) => [typology.id, typology.name])),
        brokerNames: new Map(data.brokers.map((broker) => [broker.id, broker.name])),
        incomeRangeLabels: new Map(data.incomeRanges.map((range) => [range.id, range.label])),
      },
    [data, isBrokerView],
  )

  const allLeads = useMemo(
    () =>
      sortByEntryDesc(
        isBrokerView ? (data?.leads ?? []).filter((lead) => lead.brokerId === myBrokerId) : (data?.leads ?? []),
      ),
    [data, isBrokerView, myBrokerId],
  )
  const poolLeads = useMemo(() => allLeads.filter(isPoolLead), [allLeads])
  const regions = useMemo(() => regionOptions(allLeads), [allLeads])
  const sortedBrokers = useMemo(
    () => [...(data?.brokers ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [data],
  )
  const sheetIds = useMemo(() => new Set((sheets ?? []).map((sheet) => sheet.sheetId)), [sheets])
  const filtered = useMemo(() => filterLeads(allLeads, filters, sheetIds), [allLeads, filters, sheetIds])
  // Leads importados das planilhas lidas hoje (o número em destaque acima das tabelas).
  const importedCount = useMemo(
    () => allLeads.filter((lead) => lead.sourceSheetId && sheetIds.has(lead.sourceSheetId)).length,
    [allLeads, sheetIds],
  )
  const isFiltering = hasActiveFilter(filters)

  const showTeam = seesAllTeams()

  // Um bloco por planilha (com os leads importados dela) e, no fim, os outros leads. Sem a lista de planilhas
  // (carregando ou falhou), uma tabela só. O corretor só vê os blocos das planilhas de onde vieram leads dele.
  // Com o filtro "Planilha", só o bloco escolhido aparece.
  const blocks = useMemo(() => {
    if (!sheets) return null
    const sheetBlocks = sheets
      .filter((sheet) => !filters.sheetId || filters.sheetId === sheet.sheetId)
      .map((sheet) => ({ sheet, leads: filtered.filter((lead) => lead.sourceSheetId === sheet.sheetId) }))
      .filter((block) => !isBrokerView || block.leads.length > 0)
    const others = filtered.filter((lead) => !lead.sourceSheetId || !sheetIds.has(lead.sourceSheetId))
    const showOthers =
      filters.sheetId === NO_SHEET || (!filters.sheetId && (others.length > 0 || sheetBlocks.length === 0))
    return { sheetBlocks, others, showOthers }
  }, [sheets, sheetIds, filtered, filters.sheetId, isBrokerView])

  function updateFilter<K extends keyof StorageFilters>(key: K, value: StorageFilters[K]) {
    setFilters((current) => ({ ...current, [key]: value }))
    setFiltersVersion((version) => version + 1)
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS)
    setFiltersVersion((version) => version + 1)
  }

  function exportCsv() {
    if (!lookups) return
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
    downloadCsv(`leads-${today}.csv`, buildLeadsCsv(filtered, lookups))
  }

  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
  const importedLabel = sheets
    ? `${plural(importedCount, 'lead importado', 'leads importados')} de ${plural(sheets.length, 'planilha', 'planilhas')}`
    : plural(allLeads.length, 'lead encontrado', 'leads encontrados')
  const countLabel = isFiltering
    ? `Exibindo ${plural(filtered.length, 'lead filtrado', 'leads filtrados')} · ${importedLabel}`
    : importedLabel

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
              Armazenamento de Leads — Visão Planilha
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-body text-label-md">
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">database</span>
              <span>Base Compartilhada da Equipe</span>
            </span>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            Visualização tabular completa com filtros avançados por todas as dimensões cadastrais e exportação CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!isBrokerView && (
            <button type="button" onClick={() => setIsSyncOpen(true)} className={headerButtonClass}>
              <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">sync</span>
              <span>Sincronizar Planilha Meta</span>
            </button>
          )}
          <button type="button" onClick={exportCsv} disabled={!lookups || filtered.length === 0} className={headerButtonClass}>
            <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">download</span>
            <span>Exportar CSV</span>
          </button>
          <button type="button" onClick={() => navigate('/leads/novo')} className={primaryHeaderButtonClass}>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">person_add</span>
            <span>Novo Lead</span>
          </button>
        </div>
      </header>

      {!isBrokerView && <ReceivedSheetsCard onLinked={handleSheetLinked} />}

      {loadError && <LoadErrorBanner message="Não foi possível carregar a base de leads." onRetry={reload} />}
      {!loadError && (!data || !lookups) && <TableSkeleton label="Carregando leads..." rows={10} columns={7} />}

      {data && lookups && (
        <>
          <section aria-label="Filtros Rápidos da Planilha" className={`p-4 ${panelClass} flex flex-col gap-3.5`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">filter_list</span>
                <h2 className="font-headline text-title-md text-light-on-surface">Filtros Rápidos da Planilha</h2>
              </div>
              <button
                type="button"
                onClick={clearFilters}
                disabled={!isFiltering}
                className="font-body text-label-md text-light-primary hover:underline disabled:opacity-50 disabled:no-underline"
              >
                Limpar filtros
              </button>
            </div>

            <div
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 ${isBrokerView ? 'xl:grid-cols-8' : 'xl:grid-cols-9'}`}
            >
              <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
                <span className={filterLabelClass}>Busca Geral</span>
                <div className="relative">
                  <span
                    className="material-symbols-outlined text-body-md text-light-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    type="search"
                    value={filters.search}
                    onChange={(event) => updateFilter('search', event.target.value)}
                    placeholder="Nome, telefone..."
                    className={`${filterFieldClass} pl-8 pr-2.5`}
                  />
                </div>
              </label>

              {sheets && sheets.length > 0 && (
                <label className="flex flex-col gap-1">
                  <span className={filterLabelClass}>Planilha</span>
                  <select value={filters.sheetId} onChange={(event) => updateFilter('sheetId', event.target.value)} className={filterFieldClass}>
                    <option value="">Todas</option>
                    {sheets.map((sheet) => (
                      <option key={sheet.sheetId} value={sheet.sheetId}>
                        {sheet.sheetTitle ?? 'Planilha configurada'}
                      </option>
                    ))}
                    <option value={NO_SHEET}>Sem planilha (outros leads)</option>
                  </select>
                </label>
              )}

              <label className="flex flex-col gap-1">
                <span className={filterLabelClass}>Etapa / Fase</span>
                <select value={filters.stageId} onChange={(event) => updateFilter('stageId', event.target.value)} className={filterFieldClass}>
                  <option value="">Todas Etapas</option>
                  {data.stages.map((stage) => (
                    <option key={stage.id} value={stage.id}>
                      {stage.order}. {(isBrokerView && BROKER_STAGE_VIEW[stage.id]?.name) || stage.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className={filterLabelClass}>Temperatura</span>
                <select
                  value={filters.temperature}
                  onChange={(event) => updateFilter('temperature', event.target.value as Temperature | '')}
                  className={filterFieldClass}
                >
                  <option value="">Todas</option>
                  {TEMPERATURE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className={filterLabelClass}>Nível Consciência</span>
                <select value={filters.awareness} onChange={(event) => updateFilter('awareness', event.target.value)} className={filterFieldClass}>
                  <option value="">Todos NC</option>
                  {AWARENESS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className={filterLabelClass}>Origem</span>
                <select value={filters.originId} onChange={(event) => updateFilter('originId', event.target.value)} className={filterFieldClass}>
                  <option value="">Todas</option>
                  {data.origins.map((origin) => (
                    <option key={origin.id} value={origin.id}>{origin.name}</option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className={filterLabelClass}>Tipologia</span>
                <select value={filters.typologyId} onChange={(event) => updateFilter('typologyId', event.target.value)} className={filterFieldClass}>
                  <option value="">Todas</option>
                  {data.typologies.map((typology) => (
                    <option key={typology.id} value={typology.id}>{typology.name}</option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className={filterLabelClass}>Região</span>
                <select value={filters.region} onChange={(event) => updateFilter('region', event.target.value)} className={filterFieldClass}>
                  <option value="">Todas</option>
                  {regions.map((region) => (
                    <option key={region} value={region}>{region}</option>
                  ))}
                </select>
              </label>

              {!isBrokerView && (
                <label className="flex flex-col gap-1">
                  <span className={filterLabelClass}>Corretor</span>
                  <select value={filters.brokerId} onChange={(event) => updateFilter('brokerId', event.target.value)} className={filterFieldClass}>
                    <option value="">Todos</option>
                    <option value={NO_BROKER}>Sem corretor</option>
                    {sortedBrokers.map((broker) => (
                      <option key={broker.id} value={broker.id}>{brokerDisplayName(broker.name)}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span aria-live="polite" className="font-body text-label-lg font-semibold text-light-on-surface tabular-nums">
              {countLabel}
            </span>
            {sheetNotice && (
              <p
                role="status"
                className={`font-body text-body-sm ${sheetNotice.tone === 'success' ? 'text-success' : 'text-light-error'}`}
              >
                {sheetNotice.text}
              </p>
            )}
          </div>

          {blocks === null ? (
            <LeadsTableBlock
              key={`todos-${filtersVersion}`}
              label="Tabela de Leads"
              leads={filtered}
              lookups={lookups}
              isBrokerView={isBrokerView}
              emptyText={isFiltering ? 'Nenhum lead encontrado com esses filtros.' : 'Nenhum lead cadastrado ainda.'}
              onSelect={setSelected}
              onDelete={(lead) => void handleDeleteLead(lead)}
              deletingId={deletingLeadId}
            />
          ) : (
            <>
              {blocks.sheetBlocks.map(({ sheet, leads }) => (
                <LeadsTableBlock
                  key={`${sheet.sheetId}-${filtersVersion}`}
                  label={`Leads da planilha ${sheet.sheetTitle ?? 'configurada'}`}
                  header={
                    <SheetTitle
                      sheet={sheet}
                      showTeam={showTeam}
                      onDeleteLeads={isBrokerView ? undefined : (target) => void handleDeleteSheetLeads(target)}
                      deletingId={deletingSheetId}
                    />
                  }
                  leads={leads}
                  lookups={lookups}
                  isBrokerView={isBrokerView}
                  emptyText={isFiltering ? 'Nenhum lead desta planilha com esses filtros.' : 'Nenhum lead importado desta planilha ainda.'}
                  onSelect={setSelected}
                  onDelete={(lead) => void handleDeleteLead(lead)}
                  deletingId={deletingLeadId}
                />
              ))}
              {blocks.showOthers && (
                <LeadsTableBlock
                  key={`outros-${filtersVersion}`}
                  label="Outros leads"
                  header={
                    <div className="px-4 py-3 border-b border-light-outline-variant/40 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">
                        person_add
                      </span>
                      <h2 className="font-headline text-title-lg font-semibold text-light-on-surface">
                        {blocks.sheetBlocks.length === 0 ? 'Leads' : 'Outros leads'}
                      </h2>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {blocks.sheetBlocks.length === 0
                          ? 'Nenhuma planilha do Meta Ads configurada.'
                          : 'Cadastrados à mão, importados por arquivo ou de planilhas que não são mais lidas.'}
                      </span>
                    </div>
                  }
                  leads={blocks.others}
                  lookups={lookups}
                  isBrokerView={isBrokerView}
                  emptyText={isFiltering ? 'Nenhum lead encontrado com esses filtros.' : 'Nenhum lead cadastrado ainda.'}
                  onSelect={setSelected}
                  onDelete={(lead) => void handleDeleteLead(lead)}
                  deletingId={deletingLeadId}
                />
              )}
            </>
          )}

          <p className="font-body text-body-sm text-light-on-surface-variant">
            Total: {allLeads.length} {allLeads.length === 1 ? 'lead' : 'leads'} na base.
          </p>
        </>
      )}

      {selected && lookups && <LeadDetailsDialog lead={selected} lookups={lookups} onClose={closeDetails} />}

      {isSyncOpen && <SyncSheetDialog onClose={closeSync} onManageRoulette={openRouletteFromSync} />}

      {isRouletteOpen && (
        <RouletteDialog
          poolLeads={poolLeads}
          onClose={() => setIsRouletteOpen(false)}
          onRefreshPool={reload}
        />
      )}
    </main>
  )
}

export default ArmazenamentoPage
