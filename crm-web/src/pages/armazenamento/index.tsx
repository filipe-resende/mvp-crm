import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import SyncSheetDialog from '@/components/import/sync-sheet-dialog'
import { AWARENESS_OPTIONS, TEMPERATURE_OPTIONS } from '@/components/lead/lead-form'
import RouletteDialog from '@/components/pipeline/roulette-dialog'
import { LoadErrorBanner } from '@/components/settings/load-state'
import LeadDetailsDialog from '@/components/storage/lead-details-dialog'
import ReceivedSheetsCard from '@/components/storage/received-sheets-card'
import SheetTitle from '@/components/storage/sheet-title'
import {
  activePageButtonClass,
  badgeClass,
  filterFieldClass,
  filterLabelClass,
  headerButtonClass,
  iconButtonClass,
  pageButtonClass,
  panelClass,
  primaryHeaderButtonClass,
  tableScrollClass,
  toolbarButtonClass,
  whatsAppButtonClass,
} from '@/components/storage/storage-styles'
import { ApiError } from '@/services/api'
import { fetchPipelineData } from '@/services/pipeline.service'
import { fetchTeamSheets, removeTeamSheet } from '@/services/settings.service'
import type { TeamSheetSummary } from '@/types/settings'
import type { Lead, PipelineData, Temperature } from '@/types/pipeline'
import { downloadCsv } from '@/utils/download'
import { buildWhatsAppUrl } from '@/utils/format'
import {
  brokerLabel,
  budgetLabel,
  buildLeadsCsv,
  EMPTY_CELL,
  EMPTY_FILTERS,
  filterLeads,
  formatEntryDate,
  hasActiveFilter,
  NO_BROKER,
  PAGE_SIZE,
  regionOptions,
  sortByEntryDesc,
  stageBadgeClass,
  temperatureBadgeClass,
  temperatureLabel,
  visiblePages,
  type StorageFilters,
  type StorageLookups,
} from '@/utils/lead-storage'
import { brokerDisplayName } from '@/utils/proposal'
import { BROKER_STAGE_VIEW } from '@/components/pipeline/broker-stages'
import { getAccess, isBrokerUser, seesAllTeams } from '@/services/session.service'
import { toTelHref } from '@/utils/phone'
import { isPoolLead } from '@/utils/roulette'
import { TableSkeleton } from '@/components/ui/skeleton'

const SCROLL_STEP = 280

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
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Lead | null>(null)
  const [isSyncOpen, setIsSyncOpen] = useState(false)
  const [isRouletteOpen, setIsRouletteOpen] = useState(false)
  // Nome da planilha do Meta Ads de cada equipe, acima da tabela (falha aqui não impede a tela: o título some).
  const [sheets, setSheets] = useState<TeamSheetSummary[] | null>(null)
  const [sheetsKey, setSheetsKey] = useState(0)
  const [removingSheetId, setRemovingSheetId] = useState<string | null>(null)
  const [sheetNotice, setSheetNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let isCancelled = false
    fetchPipelineData()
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

  const handleRemoveSheet = useCallback(
    async (sheet: TeamSheetSummary) => {
      const name = sheet.sheetTitle ?? 'Planilha configurada'
      const leads = sheet.leadCount === 1 ? '1 lead importado dela' : `${sheet.leadCount} leads importados dela`
      if (
        !window.confirm(
          `Remover a planilha "${name}" e apagar ${leads}? Os leads saem do funil, com agendamentos e histórico. ` +
            'Esta ação não pode ser desfeita.',
        )
      )
        return
      setRemovingSheetId(sheet.sheetId)
      setSheetNotice(null)
      try {
        const deleted = await removeTeamSheet(sheet.sheetId)
        setSheetNotice({
          tone: 'success',
          text: `Planilha "${name}" removida e ${deleted === 1 ? '1 lead apagado' : `${deleted} leads apagados`}.`,
        })
        reload()
      } catch (error) {
        setSheetNotice({
          tone: 'error',
          text: error instanceof ApiError && error.detail ? error.detail : 'Não foi possível remover a planilha. Tente novamente.',
        })
      } finally {
        setRemovingSheetId(null)
      }
    },
    [reload],
  )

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
  const filtered = useMemo(() => filterLeads(allLeads, filters), [allLeads, filters])
  const isFiltering = hasActiveFilter(filters)

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageStart = (currentPage - 1) * PAGE_SIZE
  const pageLeads = filtered.slice(pageStart, pageStart + PAGE_SIZE)

  function updateFilter<K extends keyof StorageFilters>(key: K, value: StorageFilters[K]) {
    setFilters((current) => ({ ...current, [key]: value }))
    setPage(1)
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS)
    setPage(1)
  }

  function scrollTable(direction: -1 | 1) {
    scrollRef.current?.scrollBy({ left: direction * SCROLL_STEP, behavior: 'smooth' })
  }

  function exportCsv() {
    if (!lookups) return
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
    downloadCsv(`leads-${today}.csv`, buildLeadsCsv(filtered, lookups))
  }

  const countLabel = isFiltering
    ? `Exibindo ${filtered.length} ${filtered.length === 1 ? 'lead filtrado' : 'leads filtrados'}`
    : `Exibindo ${allLeads.length} ${allLeads.length === 1 ? 'lead encontrado' : 'leads encontrados'}`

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
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 ${isBrokerView ? 'xl:grid-cols-7' : 'xl:grid-cols-8'}`}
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

          <section aria-label="Tabela de Leads" className={`${panelClass} bg-light-surface-container-lowest overflow-hidden flex flex-col`}>
            <SheetTitle
              sheets={sheets}
              showTeam={seesAllTeams()}
              onRemove={isBrokerView ? undefined : (sheet) => void handleRemoveSheet(sheet)}
              removingId={removingSheetId}
            />
            {sheetNotice && (
              <p
                role="status"
                className={`px-4 py-2 border-b border-light-outline-variant/40 font-body text-body-sm ${sheetNotice.tone === 'success' ? 'text-success' : 'text-light-error'}`}
              >
                {sheetNotice.text}
              </p>
            )}
            <div className="px-4 py-3 bg-light-surface-container-low/80 border-b border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span aria-live="polite" className="font-body text-label-lg font-semibold text-light-on-surface tabular-nums">
                  {countLabel}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-body text-label-sm">
                  <span className="material-symbols-outlined text-body-sm" aria-hidden="true">touch_app</span>
                  <span>Clique na linha para abrir o Lead Completo</span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-body text-label-sm text-light-on-surface-variant hidden sm:inline">
                  Barra de Rolagem da Tabela de Leads:
                </span>
                <button type="button" onClick={() => scrollTable(-1)} className={toolbarButtonClass}>
                  <span className="material-symbols-outlined text-body-sm" aria-hidden="true">chevron_left</span>
                  <span>Rolar Esquerda</span>
                </button>
                <button type="button" onClick={() => scrollTable(1)} className={toolbarButtonClass}>
                  <span>Rolar Direita</span>
                  <span className="material-symbols-outlined text-body-sm" aria-hidden="true">chevron_right</span>
                </button>
              </div>
            </div>

            <div ref={scrollRef} className={tableScrollClass}>
              <table className="w-full text-left border-collapse min-w-[1240px]">
                <thead>
                  <tr className="bg-light-surface-container-low/60 border-b border-light-outline-variant/50 font-body text-label-smr text-light-on-surface-variant">
                    <th scope="col" className="py-2.5 px-3.5 font-semibold">Nome do Lead</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold">Telefone</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold">Etapa Atual</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold">Temp.</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold">NC</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold">Orçamento</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold">Tipologia</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold">Região</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold">Origem</th>
                    {!isBrokerView && <th scope="col" className="py-2.5 px-3 font-semibold">Corretor</th>}
                    <th scope="col" className="py-2.5 px-3 font-semibold">Entrada</th>
                    <th scope="col" className="py-2.5 px-3.5 text-right font-semibold">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/35 font-body text-body-sm text-light-on-surface">
                  {pageLeads.length === 0 && (
                    <tr>
                      <td colSpan={isBrokerView ? 11 : 12} className="py-10 px-4 text-center text-light-on-surface-variant">
                        {isFiltering ? 'Nenhum lead encontrado com esses filtros.' : 'Nenhum lead cadastrado ainda.'}
                      </td>
                    </tr>
                  )}
                  {pageLeads.map((lead) => {
                    const typology = lead.typologyId ? lookups.typologyNames.get(lead.typologyId) : undefined
                    return (
                      <tr
                        key={lead.id}
                        tabIndex={0}
                        onClick={() => setSelected(lead)}
                        onKeyDown={(event) => {
                          if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                            event.preventDefault()
                            setSelected(lead)
                          }
                        }}
                        className="hover:bg-light-surface-variant/30 focus-visible:bg-light-surface-variant/30 focus-visible:outline-none transition-colors cursor-pointer"
                      >
                        <td className="py-2.5 px-3.5 font-medium text-light-on-surface max-w-[240px]">
                          <span className="block truncate" title={lead.name}>{lead.name}</span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-mono-sm text-light-on-surface-variant whitespace-nowrap tabular-nums">
                          <a
                            href={toTelHref(lead.primaryPhone)}
                            title="Ligar pelo computador"
                            onClick={(event) => event.stopPropagation()}
                            className="hover:text-light-primary hover:underline underline-offset-2"
                          >
                            {lead.primaryPhone}
                          </a>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`${badgeClass} ${stageBadgeClass(lead.stageId)}`}>
                            {lookups.stageNames.get(lead.stageId) ?? lead.stageId}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`${badgeClass} ${temperatureBadgeClass(lead.temperature)}`}>
                            {temperatureLabel(lead.temperature)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-mono-sm text-light-on-surface whitespace-nowrap">{lead.awareness}</td>
                        <td className="py-2.5 px-3 text-light-on-surface-variant whitespace-nowrap">{budgetLabel(lead.budgetRange)}</td>
                        <td className="py-2.5 px-3 text-light-on-surface-variant whitespace-nowrap">{typology ?? EMPTY_CELL}</td>
                        <td className="py-2.5 px-3 text-light-on-surface-variant max-w-[180px]">
                          <span className="block truncate" title={lead.region ?? undefined}>{lead.region ?? EMPTY_CELL}</span>
                        </td>
                        <td className="py-2.5 px-3 text-light-on-surface whitespace-nowrap">
                          {lookups.originNames.get(lead.originId) ?? lead.originId}
                        </td>
                        {!isBrokerView && (
                          <td className="py-2.5 px-3 text-light-on-surface-variant max-w-[200px]">
                            <span className="block truncate">{brokerLabel(lookups, lead.brokerId)}</span>
                          </td>
                        )}
                        <td className="py-2.5 px-3 font-mono text-mono-sm text-light-on-surface-variant whitespace-nowrap tabular-nums">
                          {formatEntryDate(lead.createdAt)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Abrir ficha de ${lead.name}`}
                              onClick={(event) => {
                                event.stopPropagation()
                                setSelected(lead)
                              }}
                              className={iconButtonClass}
                            >
                              <span className="material-symbols-outlined text-body-md" aria-hidden="true">visibility</span>
                            </button>
                            <a
                              href={buildWhatsAppUrl(lead.primaryPhone)}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`WhatsApp de ${lead.name}`}
                              onClick={(event) => event.stopPropagation()}
                              className={whatsAppButtonClass}
                            >
                              <span className="material-symbols-outlined text-body-md" aria-hidden="true">chat</span>
                            </a>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 bg-light-surface-container-low/60 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-3 font-body text-body-sm text-light-on-surface-variant">
              <span>
                {filtered.length === 0
                  ? `Nenhum registro (total: ${allLeads.length} leads na base).`
                  : `Mostrando ${pageStart + 1}–${pageStart + pageLeads.length} da página ${currentPage} de ${pageCount} (total: ${allLeads.length} leads na base).`}
              </span>
              {pageCount > 1 && (
                <nav aria-label="Páginas da tabela" className="flex items-center gap-1.5 font-mono text-mono-sm">
                  <button
                    type="button"
                    aria-label="Página anterior"
                    onClick={() => setPage(currentPage - 1)}
                    disabled={currentPage === 1}
                    className={pageButtonClass}
                  >
                    ‹
                  </button>
                  {visiblePages(currentPage, pageCount).map((number) => (
                    <button
                      key={number}
                      type="button"
                      aria-current={number === currentPage ? 'page' : undefined}
                      onClick={() => setPage(number)}
                      className={number === currentPage ? activePageButtonClass : pageButtonClass}
                    >
                      {number}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label="Próxima página"
                    onClick={() => setPage(currentPage + 1)}
                    disabled={currentPage === pageCount}
                    className={pageButtonClass}
                  >
                    ›
                  </button>
                </nav>
              )}
            </div>
          </section>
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
