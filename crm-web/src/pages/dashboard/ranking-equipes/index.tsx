import { useEffect, useMemo, useState } from 'react'
import { useDashboardContext } from '@/components/dashboard/dashboard-context'
import { buildTeamRanking, pickTeamAwards, TEAM_RANKING_SIZE } from '@/components/dashboard/manager-metrics'
import PeriodFilter from '@/components/dashboard/period-filter'
import { TeamAwards, TeamPodium, TeamStandings } from '@/components/dashboard/team-championship'
import { fetchTeams, type Team } from '@/services/team.service'
import { formatLongDateRange } from '@/utils/format'

/**
 * Aba "Ranking de Equipes": o campeonato das equipes no período. Sempre todas as equipes (o filtro de equipe/corretor
 * das outras abas não vale aqui), só o período.
 */
function DashboardTeamRankingPage() {
  const { data, period, setPeriod } = useDashboardContext()
  const [teams, setTeams] = useState<Team[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let isCancelled = false
    fetchTeams()
      .then((loaded) => {
        if (isCancelled) return
        setTeams(loaded)
        setLoadError(false)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [reloadKey])

  const ranking = useMemo(
    () => buildTeamRanking(data.brokerDaily, data.brokers, teams ?? [], period),
    [data.brokerDaily, data.brokers, teams, period],
  )
  const awards = useMemo(() => pickTeamAwards(ranking), [ranking])

  return (
    <>
      <PeriodFilter idPrefix="ranking-equipes" label="Filtro de período" period={period} onApply={setPeriod} />

      {loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md bg-light-error-container text-light-on-error-container border border-light-error/30"
        >
          <span className="font-body text-body-md">
            Não foi possível carregar as equipes. Confirme se a API do CRM (crm-app) está em execução.
          </span>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="px-3 py-1.5 rounded-md bg-light-error text-light-on-error font-body text-label-md hover:opacity-90"
          >
            Tentar novamente
          </button>
        </div>
      ) : teams === null ? (
        <div className="h-80 rounded-xl skeleton" role="status" aria-label="Carregando o ranking de equipes" />
      ) : (
        <>
          <TeamPodium ranking={ranking} periodLabel={formatLongDateRange(period.from, period.to)} />
          {ranking.length > 0 && <TeamAwards awards={awards} />}
          <TeamStandings rows={ranking.slice(0, TEAM_RANKING_SIZE)} />
        </>
      )}
    </>
  )
}

export default DashboardTeamRankingPage
