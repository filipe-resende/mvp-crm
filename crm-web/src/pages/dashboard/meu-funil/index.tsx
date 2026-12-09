import { useMemo, useState } from 'react'
import { useDashboardContext } from '@/components/dashboard/dashboard-context'
import {
  formatInteger,
  formatPercent,
  formatRate,
} from '@/components/dashboard/dashboard-format'
import ExportButton from '@/components/dashboard/export-button'
import FunnelChart from '@/components/dashboard/funnel-chart'
import { buildFunnelCsv, summarizeFunnel } from '@/components/dashboard/funnel-metrics'
import { DEFAULT_LAYER_STYLE, funnelLayerStyles } from '@/components/dashboard/funnel-styles'
import PeriodFilter from '@/components/dashboard/period-filter'
import { getAccess, isBrokerUser } from '@/services/session.service'
import { downloadCsv } from '@/utils/download'
import { formatLongDateRange, formatPeriodLabel, formatShortDate } from '@/utils/format'

const ALL_TEAM = 'equipe'
const ALL_TEAM_LABEL = 'Toda a equipe (Funil de Gestor)'

const cardClass =
  'p-4 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm'

function DashboardFunnelPage() {
  const { data, period, setPeriod } = useDashboardContext()
  // Corretor: o funil é sempre o dele (sem o seletor de corretor).
  const isBrokerView = isBrokerUser()
  const [brokerId, setBrokerId] = useState(() => (isBrokerView ? (getAccess()?.brokerId ?? ALL_TEAM) : ALL_TEAM))

  const broker = data.brokers.find((item) => item.id === brokerId)
  const brokerLabel = broker?.name ?? ALL_TEAM_LABEL
  const chartTitle = isBrokerView ? 'Meu Funil' : broker ? `Funil de ${broker.name}` : 'Funil de Gestor (Toda a equipe)'

  const summary = useMemo(
    () =>
      summarizeFunnel(
        brokerId === ALL_TEAM
          ? data.daily
          : data.brokerDaily.filter((metric) => metric.brokerId === brokerId),
        period,
      ),
    [data, brokerId, period],
  )

  function handleExport() {
    const suffix = broker ? `-${broker.id}` : ''
    downloadCsv(
      `meu-funil-${period.from}_${period.to}${suffix}.csv`,
      buildFunnelCsv(summary, period, brokerLabel),
    )
  }

  return (
    <>
      <PeriodFilter idPrefix="funil" label="Filtros do funil" period={period} onApply={setPeriod}>
        {!isBrokerView && (
          <>
            <label
              htmlFor="filtro-corretor"
              className="font-body text-label-sm uppercase tracking-wider text-light-on-surface-variant inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                person
              </span>
              <span>Corretor</span>
            </label>
            <select
              id="filtro-corretor"
              value={brokerId}
              onChange={(event) => setBrokerId(event.target.value)}
              className="w-56 pl-2.5 pr-8 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 font-body text-label-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            >
              <option value={ALL_TEAM}>{ALL_TEAM_LABEL}</option>
              {data.brokers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </>
        )}
        <ExportButton onClick={handleExport} />
      </PeriodFilter>

      <div className="flex flex-col gap-0.5 px-0.5">
        <h1 className="font-headline text-title-lg text-light-on-surface">
          {formatInteger(summary.received)} leads no funil de{' '}
          {formatLongDateRange(period.from, period.to)} • {brokerLabel}
        </h1>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Métricas calculadas com base no histórico do período e corretor selecionados
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <FunnelChart
          title={chartTitle}
          periodLabel={`Período: de ${formatShortDate(period.from)} até ${formatShortDate(period.to)}`}
          layers={summary.layers}
        />

        <div className="xl:col-span-5 flex flex-col gap-3">
          {summary.layers.map((layer) => {
            const style = funnelLayerStyles[layer.id] ?? DEFAULT_LAYER_STYLE
            return (
              <article key={layer.id} className={`${cardClass} flex flex-col gap-1.5`}>
                <h2 className="font-body text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                  {layer.cardTitle}
                </h2>
                <div className="flex items-center gap-2">
                  <span
                    className="material-symbols-outlined text-title-md text-light-on-surface-variant"
                    aria-hidden="true"
                  >
                    block
                  </span>
                  <span className={`font-headline text-headline-md tabular-nums ${style.cardValue}`}>
                    {formatInteger(layer.count)}
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {layer.id === 'recebidos'
                    ? 'entrada do funil'
                    : `conversão: ${layer.conversion === null ? '—' : formatPercent(layer.conversion)}`}
                </p>
              </article>
            )
          })}

          <section aria-label="Resumo do mês" className={`${cardClass} flex flex-col gap-2.5`}>
            <header className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/30">
              <h2 className="font-body text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                Resumo do mês
              </h2>
              <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                summarize
              </span>
            </header>

            <dl className="flex flex-col divide-y divide-light-outline-variant/25">
              <div className="flex items-center justify-between py-2 gap-2">
                <dt className="font-body text-body-sm text-light-on-surface-variant">Período</dt>
                <dd className="font-body text-body-sm font-semibold text-light-on-surface">
                  {formatPeriodLabel(period.from, period.to)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 gap-2">
                <dt className="font-body text-body-sm text-light-on-surface-variant">Leads recebidos</dt>
                <dd className="font-mono text-mono-sm font-semibold text-light-on-surface tabular-nums">
                  {formatInteger(summary.received)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 gap-2">
                <dt className="font-body text-body-sm text-light-on-surface-variant">Vendas fechadas</dt>
                <dd className="font-mono text-mono-sm font-semibold text-success tabular-nums">
                  {formatInteger(summary.sales)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 gap-2">
                <dt className="font-body text-body-sm text-light-on-surface-variant">Taxa geral</dt>
                <dd className="font-mono text-mono-sm font-semibold px-2 py-0.5 rounded-full bg-light-surface-variant text-light-primary tabular-nums">
                  {formatRate(summary.overallRate)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 gap-2">
                <dt className="font-body text-body-sm text-light-on-surface-variant">Negociação/Pasta</dt>
                <dd className="font-mono text-mono-sm font-semibold text-light-on-surface tabular-nums">
                  {formatInteger(summary.negotiation)}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </>
  )
}

export default DashboardFunnelPage
