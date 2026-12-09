import { useMemo } from 'react'
import BarChartCard from '@/components/dashboard/bar-chart-card'
import { useDashboardContext } from '@/components/dashboard/dashboard-context'
import {
  formatInteger,
  formatPercent,
  formatRate,
} from '@/components/dashboard/dashboard-format'
import {
  buildDashboardCsv,
  summarizeDashboard,
} from '@/components/dashboard/dashboard-metrics'
import {
  funnelRowStyles,
  originRowStyles,
} from '@/components/dashboard/dashboard-styles'
import ExportButton from '@/components/dashboard/export-button'
import KpiCard from '@/components/dashboard/kpi-card'
import { monthLabel } from '@/components/dashboard/month-period'
import MonthYearFilter from '@/components/dashboard/month-year-filter'
import PeriodFilter from '@/components/dashboard/period-filter'
import { isBrokerUser } from '@/services/session.service'
import { downloadCsv } from '@/utils/download'
import { formatLongDateRange, formatShortDate } from '@/utils/format'

function DashboardOverviewPage() {
  const { data, period, setPeriod } = useDashboardContext()
  // Corretor: filtro por mês/ano e números só dele (o diário vem montado com os dados dele).
  const isBrokerView = isBrokerUser()

  const summary = useMemo(
    () => summarizeDashboard(data.daily, data.stages, data.origins, period),
    [data, period],
  )

  const periodBadge = isBrokerView
    ? `Período: ${monthLabel(period)}`
    : `Período: de ${formatShortDate(period.from)} até ${formatShortDate(period.to)}`

  function handleExport() {
    downloadCsv(
      `dashboard-${period.from}_${period.to}.csv`,
      buildDashboardCsv(summary, period),
    )
  }

  return (
    <>
      {isBrokerView ? (
        <MonthYearFilter period={period} onApply={setPeriod} />
      ) : (
        <PeriodFilter
          idPrefix="dashboard"
          label="Filtro de período"
          period={period}
          onApply={setPeriod}
        >
          <ExportButton onClick={handleExport} />
        </PeriodFilter>
      )}

      <div className="flex flex-col gap-0.5 px-0.5">
        <h1 className="font-headline text-title-lg text-light-on-surface">
          {formatInteger(summary.totalLeads)} leads no funil{' '}
          {isBrokerView ? `em ${monthLabel(period)}` : `de ${formatLongDateRange(period.from, period.to)}`}
        </h1>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Métricas calculadas com base no histórico do {isBrokerView ? 'mês' : 'período'} selecionado
        </p>
      </div>

      <section
        aria-label="Indicadores principais"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
      >
        <KpiCard
          title="Leads totais"
          value={formatInteger(summary.totalLeads)}
          caption={`${formatInteger(summary.inProgress)} em andamento`}
          icon="group"
          iconFilled
          iconClassName="bg-light-primary/10 text-light-primary"
        />
        <KpiCard
          title="Vendas concluídas"
          value={formatInteger(summary.sales)}
          caption="conversões realizadas"
          icon="check_circle"
          iconFilled
          iconClassName="bg-success-container text-success"
          valueClassName="text-success"
        />
        <KpiCard
          title="Taxa de conversão geral"
          value={formatRate(summary.conversionRate)}
          caption="leads → vendas"
          icon="percent"
          iconClassName="bg-light-primary/10 text-light-primary"
          valueClassName="text-light-primary"
        />
        <KpiCard
          title="Em proposta/negociação"
          value={formatInteger(summary.inNegotiation)}
          caption={`${formatInteger(summary.hotLeads)} leads quentes no funil`}
          icon="local_fire_department"
          iconFilled
          iconClassName="bg-light-error-container text-light-error"
        />
      </section>

      <div className="flex flex-col gap-5">
        <BarChartCard
          title={`Funil de Conversão (${summary.funnel.length - 1} Etapas)`}
          subtitle={`Passagens no ${isBrokerView ? 'mês' : 'período'} • % de conversão por etapa-base`}
          periodLabel={periodBadge}
          rows={summary.totalLeads > 0 ? summary.funnel : []}
          rowStyles={funnelRowStyles}
          formatPercent={formatPercent}
          emptyMessage="Nenhum lead recebido no período selecionado."
        />
        <BarChartCard
          title="Origem dos Leads"
          periodLabel={periodBadge}
          headerIcon="hub"
          rows={summary.origins.filter((row) => row.count > 0)}
          rowStyles={originRowStyles}
          formatPercent={formatPercent}
          emptyMessage="Nenhum lead com origem registrada no período."
          highlightTopRows={2}
        />
      </div>
    </>
  )
}

export default DashboardOverviewPage
