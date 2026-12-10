import { useCallback, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { toSaoPauloDate } from '@/components/dashboard/performance-metrics'
import TeamBrokerFilter from '@/components/dashboard/team-broker-filter'
import BrokerRankingTable from '@/components/reports/broker-ranking-table'
import DailyVolumeChart from '@/components/reports/daily-volume-chart'
import DistributionList from '@/components/reports/distribution-list'
import FunnelSection from '@/components/reports/funnel-section'
import ManagementSection from '@/components/reports/management-section'
import ReportKpiCard from '@/components/reports/report-kpi-card'
import ReportListDialog, { type ReportListContent } from '@/components/reports/report-list-dialog'
import { CsvButton, PdfButton } from '@/components/reports/report-section-header'
import { filterCardClass, periodPillClass, selectClass } from '@/components/reports/report-styles'
import ReportsHeader from '@/components/reports/reports-header'
import { useReportsData } from '@/components/reports/use-reports-data'
import { LoadErrorBanner } from '@/components/settings/load-state'
import { getAccess, isBrokerUser } from '@/services/session.service'
import type { DateRange } from '@/types/date-range'
import type { ReportPeriod } from '@/types/reports'
import { downloadCsv, toCsv } from '@/utils/download'
import {
  ALL_BROKERS,
  ALL_ORIGINS,
  buildBrokerRows,
  buildClassicCsv,
  buildDailyVolume,
  buildDistributionCsvLines,
  buildFunnel,
  buildFunnelCsvLines,
  buildLookups,
  buildOriginDistribution,
  buildRankingCsvLines,
  buildRegionDistribution,
  buildStalledCsvLines,
  CLASSIC_PERIODS,
  describePeriod,
  filterLeads,
  filterOverdueQueue,
  formatPercentage,
  FORWARDED,
  groupStalledByBroker,
  isStalled,
  LEAD_LIST_COLUMNS,
  META_ADS_ALL,
  QUEUE_LIST_COLUMNS,
  ratio,
  resolvePeriodRange,
  shiftIsoDate,
  sortByCommercialResult,
  summarizeKpis,
  toLeadRows,
  toQueueRows,
} from '@/utils/reports'
import { DashboardSkeleton } from '@/components/ui/skeleton'
import { brokerIdsInFilter, matchesTeamFilter } from '@/utils/team-filter'

function ClassicReportsPage() {
  const { data, hasError, now, reload } = useReportsData()
  const today = toSaoPauloDate(now)
  const [period, setPeriod] = useState<ReportPeriod>('30d')
  const [customRange, setCustomRange] = useState<DateRange>(() => ({ from: shiftIsoDate(today, -29), to: today }))
  // Todo mundo vê todas as equipes e corretores; o corretor começa filtrado nele mesmo.
  const isBrokerView = isBrokerUser()
  const myBrokerId = getAccess()?.brokerId ?? null
  const [brokerId, setBrokerId] = useState(() => (isBrokerView && myBrokerId ? myBrokerId : ALL_BROKERS))
  // Equipe escolhida; vazia = todas.
  const [teamId, setTeamId] = useState('')
  const [originFilter, setOriginFilter] = useState(ALL_ORIGINS)
  const [dialog, setDialog] = useState<ReportListContent | null>(null)
  const closeDialog = useCallback(() => setDialog(null), [])

  const periodLabel = describePeriod(period)
  const range = useMemo(() => resolvePeriodRange(period, today, customRange), [period, today, customRange])

  const report = useMemo(() => {
    if (!data) return null
    const teamFilter = { teamId, brokerId: '' }
    const leads = filterLeads(
      data.history.filter((lead) => matchesTeamFilter(lead, teamFilter)),
      { range, brokerId, originFilter },
    )
    const teamBrokerIds = brokerIdsInFilter(data.brokers, teamFilter)
    const teamBrokers = teamBrokerIds ? data.brokers.filter((broker) => teamBrokerIds.has(broker.id)) : data.brokers
    const brokers =
      brokerId === ALL_BROKERS ? teamBrokers : data.brokers.filter((broker) => broker.id === brokerId)
    const overdue = filterOverdueQueue(data.queue, today, brokerId).filter(
      (item) => !teamBrokerIds || (item.brokerId !== null && teamBrokerIds.has(item.brokerId)),
    )
    const stalledLeads = leads.filter((lead) => isStalled(lead, now))
    return {
      leads,
      overdue,
      stalledLeads,
      redistributed: leads.filter((lead) => lead.redistributed),
      lookups: buildLookups(data),
      funnel: buildFunnel(leads, data.stages),
      ranking: sortByCommercialResult(buildBrokerRows(leads, brokers, now)),
      volume: buildDailyVolume(leads, range, today),
      origins: buildOriginDistribution(leads, data.origins),
      regions: buildRegionDistribution(leads),
      stalledByBroker: groupStalledByBroker(leads, data.brokers, now),
      kpis: summarizeKpis(leads, overdue.length, now),
    }
  }, [data, range, brokerId, teamId, originFilter, today, now])

  function handlePrintBroker(id: string) {
    flushSync(() => setBrokerId(id))
    window.print()
  }

  function handleExportAll() {
    if (!report) return
    downloadCsv(
      'relatorio-comercial-classico.csv',
      buildClassicCsv({
        periodLabel,
        kpis: report.kpis,
        funnel: report.funnel,
        ranking: report.ranking,
        origins: report.origins,
        regions: report.regions,
      }),
    )
  }

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <ReportsHeader
        isReady={report !== null}
        onRefresh={reload}
        onExportCsv={handleExportAll}
        isBrokerView={isBrokerView}
      />

      <section
        aria-label="Filtros do Relatório Clássico"
        className={`${filterCardClass} flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-body text-label-md text-light-on-surface-variant mr-1">Período:</span>
          {CLASSIC_PERIODS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={period === option.value}
              onClick={() => setPeriod(option.value)}
              className={periodPillClass(period === option.value)}
            >
              {option.label}
            </button>
          ))}
          {period === 'personalizado' && (
            <div className="flex items-center gap-1.5 ml-1">
              <input
                type="date"
                aria-label="Data inicial"
                value={customRange.from}
                onChange={(event) => setCustomRange((current) => ({ ...current, from: event.target.value || current.from }))}
                className={selectClass}
              />
              <span className="font-body text-body-sm text-light-on-surface-variant">até</span>
              <input
                type="date"
                aria-label="Data final"
                value={customRange.to}
                onChange={(event) => setCustomRange((current) => ({ ...current, to: event.target.value || current.to }))}
                className={selectClass}
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {data && (
            <TeamBrokerFilter
              idPrefix="relatorio-classico"
              value={{ teamId, brokerId: brokerId === ALL_BROKERS ? '' : brokerId }}
              onChange={(next) => {
                setTeamId(next.teamId)
                setBrokerId(next.brokerId || ALL_BROKERS)
              }}
              brokers={data.brokers}
              labelClassName="font-body text-label-md text-light-on-surface-variant inline-flex items-center gap-1 shrink-0"
              selectClassName={selectClass}
            />
          )}
          <label className="flex items-center gap-2">
            <span className="font-body text-label-md text-light-on-surface-variant shrink-0">Origem do Lead</span>
            <select
              aria-label="Filtrar por Origem do Lead"
              value={originFilter}
              onChange={(event) => setOriginFilter(event.target.value)}
              className={selectClass}
            >
              <option value={ALL_ORIGINS}>Todas</option>
              <option value={META_ADS_ALL}>⭐ Meta ADS (todas as fontes)</option>
              <option value={FORWARDED}>🔁 Encaminhados por mim</option>
              {data?.origins.map((origin) => (
                <option key={origin.id} value={origin.id}>
                  {origin.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {hasError && <LoadErrorBanner message="Não foi possível carregar os relatórios." onRetry={reload} />}
      {!report && !hasError && <DashboardSkeleton label="Carregando relatórios..." />}

      {report && (
        <>
          <section aria-label="Indicadores Gerais" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            <ReportKpiCard label="Leads no Período" value={String(report.kpis.leads)} caption={periodLabel} />
            <ReportKpiCard
              label="Vendas Concluídas"
              value={String(report.kpis.sales)}
              caption={`Taxa Geral: ${formatPercentage(ratio(report.kpis.sales, report.kpis.leads))}`}
              tone="success"
            />
            <ReportKpiCard
              label="Visitas Agendadas / Feitas"
              value={String(report.kpis.visitsDone)}
              caption={`Agendadas: ${report.kpis.visitsScheduled}`}
              tone="primary"
            />
            <ReportKpiCard
              label="Leads Parados (>5 dias)"
              value={String(report.stalledLeads.length)}
              caption={`Follow-ups vencidos: ${report.overdue.length}`}
              tone="error"
            />
          </section>

          <FunnelSection
            rows={report.funnel}
            onExportCsv={() => downloadCsv('funil-de-vendas.csv', toCsv(buildFunnelCsvLines(report.funnel)))}
          />

          <BrokerRankingTable
            rows={report.ranking}
            onExportCsv={() => downloadCsv('ranking-corretores.csv', toCsv(buildRankingCsvLines(report.ranking)))}
            onPrintBroker={handlePrintBroker}
          />

          <DailyVolumeChart points={report.volume} periodLabel={periodLabel} />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <DistributionList
              title="Distribuição por Origem"
              subtitle="Desempenho e conversão por canal de captação"
              rows={report.origins}
              variant="origin"
              action={
                <CsvButton
                  onClick={() =>
                    downloadCsv('distribuicao-origem.csv', toCsv(buildDistributionCsvLines('Origem', report.origins)))
                  }
                />
              }
            />
            <DistributionList
              title="Distribuição por Região / Bairro"
              subtitle="Interesse imobiliário por localidade"
              rows={report.regions}
              variant="region"
              action={<PdfButton label="PDF" />}
            />
          </div>

          <ManagementSection
            stalledTotal={report.stalledLeads.length}
            stalledByBroker={report.stalledByBroker}
            overdueCount={report.overdue.length}
            redistributedCount={report.redistributed.length}
            onExportCsv={() =>
              downloadCsv(
                'gestao-comercial.csv',
                toCsv(buildStalledCsvLines(report.stalledByBroker, report.overdue.length, report.redistributed.length)),
              )
            }
            onShowStalled={() =>
              setDialog({
                title: 'Leads Parados há mais de 5 dias',
                columns: LEAD_LIST_COLUMNS,
                rows: toLeadRows(report.stalledLeads, report.lookups, now),
              })
            }
            onShowOverdue={() =>
              setDialog({
                title: 'Follow-ups / Tarefas Vencidas',
                columns: QUEUE_LIST_COLUMNS,
                rows: toQueueRows(report.overdue, report.lookups),
              })
            }
            onShowRedistributed={() =>
              setDialog({
                title: 'Leads Redistribuídos no Sistema',
                columns: LEAD_LIST_COLUMNS,
                rows: toLeadRows(report.redistributed, report.lookups, now),
              })
            }
          />
        </>
      )}

      {dialog && <ReportListDialog content={dialog} onClose={closeDialog} />}
    </main>
  )
}

export default ClassicReportsPage
