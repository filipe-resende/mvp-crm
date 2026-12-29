import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import type { DashboardContextValue } from '@/components/dashboard/dashboard-context'
import { fetchDashboardData, type DashboardData } from '@/services/dashboard.service'
import { getAccess, isBrokerUser, seesAllTeams } from '@/services/session.service'
import type { DateRange } from '@/types/date-range'
import { DashboardSkeleton } from '@/components/ui/skeleton'
import { EMPTY_TEAM_FILTER, type TeamBrokerFilterValue } from '@/utils/team-filter'

const DEFAULT_PERIOD: DateRange = { from: '2026-12-01', to: '2026-12-31' }

interface DashboardTab {
  label: string
  to?: string
  icon?: string
  iconClass?: string
  /** Só gerência: o corretor não vê (modelo `corretores/dashboard`). */
  managementOnly?: boolean
  /** Só quem vê todas as equipes: gerente regional, diretor e superadmin. */
  allTeamsOnly?: boolean
}

const DASHBOARD_TABS: DashboardTab[] = [
  { label: 'Visão Geral', to: 'visao-geral' },
  { label: 'Meu Funil', to: 'meu-funil' },
  { label: 'Performance do Dia', to: 'performance-do-dia', icon: 'bolt', iconClass: 'text-accent' },
  { label: 'Painel do Gerente', to: 'painel-do-gerente', managementOnly: true },
  // Aberta a todos, como os filtros de equipe: o campeonato é para o time inteiro acompanhar.
  { label: 'Ranking de Equipes', to: 'ranking-equipes', icon: 'emoji_events', iconClass: 'text-[#b8891f]' },
  { label: 'Leads Recebidos', to: 'leads-recebidos', icon: 'move_to_inbox', iconClass: 'text-light-primary', allTeamsOnly: true },
]

const tabBase =
  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm font-body text-label-md transition-colors duration-150 ease-out'
const tabActive = 'bg-light-primary text-light-on-primary shadow-sm'
const tabIdle =
  'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'

function TabContent({ tab, isActive }: { tab: DashboardTab; isActive: boolean }) {
  const icon = isActive ? 'change_history' : tab.icon
  return (
    <>
      {icon && (
        <span
          className={`material-symbols-outlined text-body-md ${isActive ? '' : (tab.iconClass ?? '')}`}
          aria-hidden="true"
        >
          {icon}
        </span>
      )}
      <span>{tab.label}</span>
    </>
  )
}

function DashboardLayout() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [period, setPeriod] = useState<DateRange>(DEFAULT_PERIOD)
  const isBrokerView = isBrokerUser()
  const canSeeAllTeams = seesAllTeams()
  // Equipe e corretor valem para todas as abas, como o período. Todo mundo vê todas as equipes; o corretor começa
  // filtrado nele mesmo e pode trocar para ver os colegas e as outras equipes.
  const [filter, setFilter] = useState<TeamBrokerFilterValue>(() => {
    const ownBrokerId = isBrokerView ? getAccess()?.brokerId : null
    return ownBrokerId ? { teamId: '', brokerId: ownBrokerId } : EMPTY_TEAM_FILTER
  })

  useEffect(() => {
    let isCancelled = false

    fetchDashboardData(filter)
      .then((dashboardData) => {
        if (isCancelled) return
        setData(dashboardData)
        setLoadError(null)
      })
      .catch(() => {
        if (isCancelled) return
        setLoadError(
          'Não foi possível carregar o dashboard. Confirme se a API do CRM (crm-app) está em execução.',
        )
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [reloadKey, filter])

  function handleRetry() {
    setIsLoading(true)
    setLoadError(null)
    setReloadKey((key) => key + 1)
  }

  const context: DashboardContextValue | null = data ? { data, period, setPeriod, filter, setFilter } : null

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <nav
          aria-label="Visões do Dashboard"
          className="inline-flex self-start flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 shadow-sm"
        >
          {DASHBOARD_TABS.filter(
            (tab) => (!tab.managementOnly || !isBrokerView) && (!tab.allTeamsOnly || canSeeAllTeams),
          ).map((tab) =>
            tab.to ? (
              <NavLink
                key={tab.label}
                to={tab.to}
                className={({ isActive }) => `${tabBase} ${isActive ? tabActive : tabIdle}`}
              >
                {({ isActive }) => <TabContent tab={tab} isActive={isActive} />}
              </NavLink>
            ) : (
              <button
                key={tab.label}
                type="button"
                title="Em breve"
                className={`${tabBase} ${tabIdle}`}
              >
                <TabContent tab={tab} isActive={false} />
              </button>
            ),
          )}
        </nav>
      </header>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md bg-light-error-container text-light-on-error-container border border-light-error/30"
        >
          <span className="inline-flex items-center gap-2 font-body text-body-md">
            <span className="material-symbols-outlined text-title-md text-light-error" aria-hidden="true">
              error
            </span>
            {loadError}
          </span>
          <button
            type="button"
            onClick={handleRetry}
            className="px-3 py-1.5 rounded-md bg-light-error text-light-on-error font-body text-label-md hover:opacity-90"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {isLoading && !data && (
        <DashboardSkeleton label="Carregando dashboard..." />
      )}

      {context && <Outlet context={context} />}
    </main>
  )
}

export default DashboardLayout
