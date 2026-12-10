import { useEffect, useMemo, useState } from 'react'
import BrokerRankingTable from '@/components/dashboard/broker-ranking-table'
import { useDashboardContext } from '@/components/dashboard/dashboard-context'
import {
  formatCompactCurrency,
  formatCurrency,
  formatDecimal,
  formatInteger,
  formatRate,
  formatSigned,
} from '@/components/dashboard/dashboard-format'
import ExportButton from '@/components/dashboard/export-button'
import FunnelComparison from '@/components/dashboard/funnel-comparison'
import FunnelVelocityPanel from '@/components/dashboard/funnel-velocity-panel'
import HealthAlertsPanel from '@/components/dashboard/health-alerts-panel'
import LeadQualityPanel from '@/components/dashboard/lead-quality-panel'
import {
  buildBrokerRanking,
  buildFunnelComparison,
  buildHealthAlerts,
  buildManagerCsv,
  findStalledLeads,
  FIXED_TICKET,
  summarizeBusiness,
  summarizeLeadQuality,
  summarizeVelocity,
} from '@/components/dashboard/manager-metrics'
import ManagerSection from '@/components/dashboard/manager-section'
import PeriodFilter from '@/components/dashboard/period-filter'
import TeamBrokerFilter from '@/components/dashboard/team-broker-filter'
import { fetchLeadHistory } from '@/services/manager.service'
import type { LeadHistoryEntry } from '@/types/manager'
import { downloadCsv } from '@/utils/download'
import { formatPeriodLabel, formatShortDate } from '@/utils/format'
import { brokerIdsInFilter, brokersInTeam, matchesTeamFilter } from '@/utils/team-filter'
import { DashboardSkeleton } from '@/components/ui/skeleton'

interface OverviewCard {
  title: string
  badge: string
  badgeClass: string
  value: string
  valueClass: string
  caption: string
  captionClass: string
}

function DashboardManagerPage() {
  const { data, period, setPeriod, filter, setFilter } = useDashboardContext()
  const [allHistory, setHistory] = useState<LeadHistoryEntry[] | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [brokerAId, setBrokerAId] = useState<string | null>(null)
  const [brokerBId, setBrokerBId] = useState<string | null>(null)
  const [now] = useState(() => new Date())

  useEffect(() => {
    let isCancelled = false

    fetchLeadHistory()
      .then((leads) => {
        if (isCancelled) return
        setHistory(leads)
        setLoadError(null)
      })
      .catch(() => {
        if (isCancelled) return
        setLoadError(
          'Não foi possível carregar a base de leads do painel. Confirme se a API do CRM (crm-app) está em execução.',
        )
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [reloadKey])

  // Filtro de equipe/corretor: o diário consolidado já vem filtrado pela API; a base de leads, o diário por corretor e
  // os corretores são filtrados aqui.
  const history = useMemo(
    () => allHistory?.filter((lead) => matchesTeamFilter(lead, filter)) ?? null,
    [allHistory, filter],
  )
  const teamBrokers = useMemo(() => brokersInTeam(data.brokers, filter.teamId), [data.brokers, filter.teamId])
  const rankingBrokers = useMemo(
    () => (filter.brokerId ? teamBrokers.filter((broker) => broker.id === filter.brokerId) : teamBrokers),
    [teamBrokers, filter.brokerId],
  )
  const brokerDaily = useMemo(() => {
    const brokerIds = brokerIdsInFilter(data.brokers, filter)
    return brokerIds ? data.brokerDaily.filter((metric) => brokerIds.has(metric.brokerId)) : data.brokerDaily
  }, [data.brokerDaily, data.brokers, filter])

  const overview = useMemo(() => summarizeBusiness(data.daily, period), [data.daily, period])
  const ranking = useMemo(
    () => buildBrokerRanking(brokerDaily, rankingBrokers, history ?? [], period),
    [brokerDaily, rankingBrokers, history, period],
  )

  // Comparativo: começa pelo corretor filtrado (ou os dois primeiros do ranking), entre os corretores da equipe.
  const brokerA =
    teamBrokers.find((broker) => broker.id === (brokerAId ?? filter.brokerId)) ?? ranking[0]?.broker ?? teamBrokers[0]
  const brokerB =
    teamBrokers.find((broker) => broker.id === brokerBId) ??
    ranking.find((row) => row.broker.id !== brokerA?.id)?.broker ??
    teamBrokers.find((broker) => broker.id !== brokerA?.id)

  const comparison = useMemo(
    () =>
      buildFunnelComparison(data.daily, data.brokerDaily, brokerA?.id ?? '', brokerB?.id ?? '', period),
    [data.daily, data.brokerDaily, brokerA, brokerB, period],
  )
  const quality = useMemo(
    () => (history ? summarizeLeadQuality(history, data.origins, period) : null),
    [history, data.origins, period],
  )
  const velocity = useMemo(
    () => (history ? summarizeVelocity(history, period) : null),
    [history, period],
  )
  const stalled = useMemo(() => (history ? findStalledLeads(history, now) : []), [history, now])
  const alerts = useMemo(
    () => (history ? buildHealthAlerts(history, ranking, period, now) : null),
    [history, ranking, period, now],
  )

  const { current } = overview
  const overviewCards: OverviewCard[] = [
    {
      title: 'VGV Vendido (Mês)',
      badge: `${formatInteger(current.sales)} un.`,
      badgeClass: 'bg-success-container text-on-success-container',
      value: formatCompactCurrency(overview.soldVgv),
      valueClass: 'text-success',
      caption: `vs. mês anterior: ${formatCompactCurrency(overview.previousSoldVgv)}`,
      captionClass: 'text-light-on-surface-variant',
    },
    {
      title: 'VGV Reservado / Negociação',
      badge: `${formatInteger(current.reservation + current.negotiation)} un.`,
      badgeClass: 'bg-warning-container text-on-warning-container',
      value: formatCompactCurrency(overview.reservedVgv + overview.negotiationVgv),
      valueClass: 'text-light-on-surface',
      caption: `Reserva: ${formatCompactCurrency(overview.reservedVgv)} (${formatInteger(current.reservation)}) • Negoc: ${formatCompactCurrency(overview.negotiationVgv)} (${formatInteger(current.negotiation)})`,
      captionClass: 'text-light-on-surface-variant',
    },
    {
      title: 'Leads Recebidos vs Vendas',
      badge: 'Entrada',
      badgeClass: 'bg-light-surface-variant text-light-primary',
      value: `${formatInteger(current.leads)} → ${formatInteger(current.sales)} vendas`,
      valueClass: 'text-light-on-surface',
      caption: `Delta de leads: ${formatSigned(overview.leadDelta, formatInteger)} leads`,
      captionClass: overview.leadDelta < 0 ? 'text-light-error' : 'text-success',
    },
    {
      title: 'Taxa Geral de Conversão',
      badge: 'Funil',
      badgeClass: 'bg-light-surface-variant text-light-primary',
      value: formatRate(overview.conversionRate),
      valueClass: 'text-light-primary',
      caption: `vs. mês anterior: ${formatSigned(overview.conversionDelta, formatDecimal)} p.p.`,
      captionClass: overview.conversionDelta < 0 ? 'text-light-error' : 'text-success',
    },
  ]

  function handleExport() {
    downloadCsv(
      `painel-do-gerente-${period.from}_${period.to}.csv`,
      buildManagerCsv(overview, ranking, period),
    )
  }

  function handleRetry() {
    setIsLoading(true)
    setLoadError(null)
    setReloadKey((key) => key + 1)
  }

  const subtitleParts = [formatPeriodLabel(period.from, period.to)]
  if (history) subtitleParts.push(`${formatInteger(history.length)} leads totais no banco`)

  return (
    <>
      <PeriodFilter
        idPrefix="painel-gerente"
        label="Filtro de período"
        period={period}
        onApply={setPeriod}
      >
        <TeamBrokerFilter idPrefix="painel-gerente" value={filter} onChange={setFilter} brokers={data.brokers} />
        <ExportButton onClick={handleExport} />
      </PeriodFilter>

      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Visão Executiva &amp; Controle de Time
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {subtitleParts.join(' • ')}
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-light-surface-variant text-light-primary font-mono text-mono-sm font-semibold">
          Período: de {formatShortDate(period.from)} até {formatShortDate(period.to)}
        </span>
      </div>

      <ManagerSection
        title="1. Visão Geral do Negócio"
        subtitle="VGV e volumetria acumulados do período selecionado com comparativo sobre o mês anterior"
        aside={
          <span className="px-3 py-1 rounded-full bg-warning-container text-on-warning-container font-mono text-mono-sm font-semibold tabular-nums">
            Ticket Médio Fixo: {formatCurrency(FIXED_TICKET)}
          </span>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
          {overviewCards.map((card) => (
            <article
              key={card.title}
              className="h-full p-4 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/35 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-body text-label-smr text-light-on-surface-variant">
                  {card.title}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-mono-sm tabular-nums ${card.badgeClass}`}
                >
                  {card.badge}
                </span>
              </div>
              <p className={`font-headline text-headline-lg tabular-nums ${card.valueClass}`}>
                {card.value}
              </p>
              <p className={`font-body text-body-sm tabular-nums ${card.captionClass}`}>
                {card.caption}
              </p>
            </article>
          ))}
        </div>
      </ManagerSection>

      <ManagerSection
        title="2. Comparativo por Corretor (Ranking Operacional)"
        subtitle="Desempenho individual, taxa de conversão (visita → venda), ticket médio e tempo médio até o primeiro contato"
        headerClassName="flex flex-wrap items-start justify-between gap-3"
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-body text-label-sm">
              Destaque de Performance
            </span>
            <span className="px-2.5 py-1 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm">
              Atenção / Ajuda
            </span>
          </div>
        }
      >
        <BrokerRankingTable rows={ranking} />
      </ManagerSection>

      <FunnelComparison
        stages={comparison}
        brokers={teamBrokers}
        brokerA={brokerA}
        brokerB={brokerB}
        onBrokerAChange={setBrokerAId}
        onBrokerBChange={setBrokerBId}
      />

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md bg-light-error-container text-light-on-error-container border border-light-error/30"
        >
          <span className="font-body text-body-md">{loadError}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="px-3 py-1.5 rounded-md bg-light-error text-light-on-error font-body text-label-md hover:opacity-90"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {isLoading && !history && (
        <DashboardSkeleton label="Carregando base de leads..." />
      )}

      {quality && velocity && alerts && (
        <>
          <LeadQualityPanel quality={quality} />
          <FunnelVelocityPanel
            velocity={velocity}
            stalled={stalled}
            stages={data.stages}
            brokers={data.brokers}
          />
          <HealthAlertsPanel alerts={alerts} brokers={data.brokers} />
        </>
      )}
    </>
  )
}

export default DashboardManagerPage
