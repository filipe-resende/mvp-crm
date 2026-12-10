import { useCallback, useMemo, useState } from 'react'
import BottleneckCard from '@/components/reports/bottleneck-card'
import InsightsPanel from '@/components/reports/insights-panel'
import OldestLeadsTable from '@/components/reports/oldest-leads-table'
import ReportKpiCard from '@/components/reports/report-kpi-card'
import ReportListDialog, { type ReportListContent } from '@/components/reports/report-list-dialog'
import { filterCardClass, periodPillClass, sectionPillClass, selectClass } from '@/components/reports/report-styles'
import ReportsHeader from '@/components/reports/reports-header'
import StageReportList from '@/components/reports/stage-report-list'
import TeamPerformanceTable from '@/components/reports/team-performance-table'
import { useReportsData } from '@/components/reports/use-reports-data'
import { toSaoPauloDate } from '@/components/dashboard/performance-metrics'
import TeamBrokerFilter from '@/components/dashboard/team-broker-filter'
import { LoadErrorBanner } from '@/components/settings/load-state'
import type { ManagerReportSection, ReportPeriod } from '@/types/reports'
import { downloadCsv } from '@/utils/download'
import {
  ALL_BROKERS,
  ALL_ORIGINS,
  buildBrokerRows,
  buildInsights,
  buildLookups,
  buildManagerCsv,
  buildStageReport,
  describePeriod,
  filterLeads,
  filterOverdueQueue,
  findBottleneck,
  findOldestStalledLeads,
  formatPercentage,
  LEAD_DETAIL_COLUMNS,
  LEAD_LIST_COLUMNS,
  MANAGER_PERIODS,
  ratio,
  resolvePeriodRange,
  sortByTeamHealth,
  summarizeKpis,
  toLeadDetailRows,
  toLeadRows,
} from '@/utils/reports'
import { DashboardSkeleton } from '@/components/ui/skeleton'
import {
  brokerIdsInFilter,
  EMPTY_TEAM_FILTER,
  matchesTeamFilter,
  type TeamBrokerFilterValue,
} from '@/utils/team-filter'

const SECTIONS_WITH_STAGES: ManagerReportSection[] = ['completa', 'etapas']
const SECTIONS_WITH_BOTTLENECK: ManagerReportSection[] = ['completa', 'etapas', 'gargalos']
const SECTIONS_WITH_OLDEST: ManagerReportSection[] = ['completa', 'gargalos']
const SECTIONS_WITH_INSIGHTS: ManagerReportSection[] = ['completa', 'insights']
const SECTIONS_WITH_TEAM: ManagerReportSection[] = ['completa', 'equipe']

function ManagerReportsPage() {
  const { data, hasError, now, reload } = useReportsData()
  const today = toSaoPauloDate(now)
  const [period, setPeriod] = useState<ReportPeriod>('30d')
  const [section, setSection] = useState<ManagerReportSection>('completa')
  const [filter, setFilter] = useState<TeamBrokerFilterValue>(EMPTY_TEAM_FILTER)
  const [dialog, setDialog] = useState<ReportListContent | null>(null)
  const closeDialog = useCallback(() => setDialog(null), [])

  const periodLabel = describePeriod(period)

  const report = useMemo(() => {
    if (!data) return null
    const range = resolvePeriodRange(period, today, { from: today, to: today })
    // Equipe e corretor: leads pela equipe do lead e pelo corretor; fila e corretores pelos corretores aceitos.
    const history = data.history.filter((lead) => matchesTeamFilter(lead, filter))
    const leads = filterLeads(history, { range, brokerId: ALL_BROKERS, originFilter: ALL_ORIGINS })
    const brokerIds = brokerIdsInFilter(data.brokers, filter)
    const brokers = brokerIds ? data.brokers.filter((broker) => brokerIds.has(broker.id)) : data.brokers
    const overdue = filterOverdueQueue(data.queue, today, ALL_BROKERS).filter(
      (item) => !brokerIds || (item.brokerId !== null && brokerIds.has(item.brokerId)),
    )
    const stages = buildStageReport(leads, data.stages, now)
    return {
      leads,
      brokers,
      lookups: buildLookups(data),
      kpis: summarizeKpis(leads, overdue.length, now),
      stages,
      bottleneck: findBottleneck(stages),
      insights: buildInsights(leads, brokers, now),
      team: sortByTeamHealth(buildBrokerRows(leads, brokers, now)),
      oldest: findOldestStalledLeads(leads, now),
    }
  }, [data, period, today, now, filter])

  const sectionOptions: { value: ManagerReportSection; label: string }[] = [
    { value: 'completa', label: 'Visão Completa' },
    { value: 'etapas', label: `Etapas do Pipeline (${data?.stages.length ?? 0})` },
    { value: 'gargalos', label: 'Gargalos & Prazos' },
    { value: 'insights', label: `Dicas & Perdas (${report?.insights.length ?? 0})` },
    { value: 'equipe', label: `Performance da Equipe (${report?.brokers.length ?? 0})` },
  ]

  function showStageLeads(stageId: string, stageName: string) {
    if (!report) return
    const leads = report.leads.filter((lead) => lead.stageId === stageId)
    setDialog({ title: `Leads na etapa ${stageName}`, columns: LEAD_LIST_COLUMNS, rows: toLeadRows(leads, report.lookups, now) })
  }

  function handleExportCsv() {
    if (!report) return
    downloadCsv(
      'relatorio-gerencial.csv',
      buildManagerCsv({
        periodLabel,
        kpis: report.kpis,
        stages: report.stages,
        team: report.team,
        oldest: report.oldest,
        lookups: report.lookups,
        now,
      }),
    )
  }

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <ReportsHeader isReady={report !== null} onRefresh={reload} onExportCsv={handleExportCsv} />

      <section className={`${filterCardClass} flex flex-col gap-3`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="font-headline text-headline-md text-light-on-surface">Relatórios Gerenciais Avançados</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Inteligência comercial: funil de cada etapa, prazos, gargalos, alertas de perda e performance da equipe
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0 print:hidden">
            <span className="font-body text-label-md text-light-on-surface-variant mr-1">Período:</span>
            {MANAGER_PERIODS.map((option) => (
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
            {data && (
              <span className="flex flex-wrap items-center gap-3 ml-2">
                <TeamBrokerFilter
                  idPrefix="relatorio-gerencial"
                  value={filter}
                  onChange={setFilter}
                  brokers={data.brokers}
                  labelClassName="font-body text-label-md text-light-on-surface-variant inline-flex items-center gap-1"
                  selectClassName={selectClass}
                />
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-light-outline-variant/35 print:hidden">
          {sectionOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={section === option.value}
              onClick={() => setSection(option.value)}
              className={sectionPillClass(section === option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      {hasError && <LoadErrorBanner message="Não foi possível carregar os relatórios." onRetry={reload} />}
      {!report && !hasError && <DashboardSkeleton label="Carregando relatórios..." />}

      {report && (
        <>
          <section aria-label="Indicadores do Período" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-stretch">
            <ReportKpiCard
              label="Volume no Período"
              value={String(report.kpis.leads)}
              caption={`${report.kpis.active} ativos em fluxo`}
            />
            <ReportKpiCard
              label="Conversão Geral"
              value={formatPercentage(ratio(report.kpis.sales, report.kpis.leads))}
              caption={`${report.kpis.sales} vendas concluídas`}
              tone="primary"
            />
            <ReportKpiCard
              label="Taxa de Perda"
              value={formatPercentage(ratio(report.kpis.lost, report.kpis.leads))}
              caption={`${report.kpis.lost} marcados perdidos`}
              tone="error"
            />
            <ReportKpiCard
              label="No-Show de Visitas"
              value={formatPercentage(ratio(report.kpis.noShows, report.kpis.visitsScheduled))}
              caption="Não compareceram à visita"
              tone="warning"
            />
            <ReportKpiCard
              label="Tempo Médio até Venda"
              value={report.kpis.averageDaysToSale === null ? '—' : `${report.kpis.averageDaysToSale} dias`}
              caption="Ciclo captura → fechamento"
            />
          </section>

          {SECTIONS_WITH_BOTTLENECK.includes(section) && report.bottleneck && (
            <BottleneckCard
              row={report.bottleneck}
              onShowLeads={() =>
                report.bottleneck && showStageLeads(report.bottleneck.stage.id, report.bottleneck.stage.name)
              }
            />
          )}

          {SECTIONS_WITH_STAGES.includes(section) && (
            <StageReportList
              rows={report.stages}
              bottleneckId={report.bottleneck?.stage.id ?? null}
              onShowLeads={(row) => showStageLeads(row.stage.id, row.stage.name)}
            />
          )}

          {SECTIONS_WITH_INSIGHTS.includes(section) && (
            <InsightsPanel
              insights={report.insights}
              onShowLeads={(insight) =>
                setDialog({
                  title: insight.title,
                  columns: LEAD_LIST_COLUMNS,
                  rows: toLeadRows(insight.leads, report.lookups, now),
                })
              }
            />
          )}

          {SECTIONS_WITH_TEAM.includes(section) && <TeamPerformanceTable rows={report.team} />}

          {SECTIONS_WITH_OLDEST.includes(section) && (
            <OldestLeadsTable
              leads={report.oldest}
              lookups={report.lookups}
              now={now}
              onOpenLead={(lead) =>
                setDialog({
                  title: lead.name,
                  subtitle: 'Detalhes do lead',
                  columns: LEAD_DETAIL_COLUMNS,
                  rows: toLeadDetailRows(lead, report.lookups, now),
                })
              }
            />
          )}
        </>
      )}

      {dialog && <ReportListDialog content={dialog} onClose={closeDialog} />}
    </main>
  )
}

export default ManagerReportsPage
