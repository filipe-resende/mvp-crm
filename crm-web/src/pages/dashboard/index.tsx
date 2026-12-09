import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import type { DashboardContextValue } from '@/components/dashboard/dashboard-context'
import { fetchDashboardData, type DashboardData } from '@/services/dashboard.service'
import { isBrokerUser } from '@/services/session.service'
import type { DateRange } from '@/types/date-range'

const DEFAULT_PERIOD: DateRange = { from: '2026-12-01', to: '2026-12-31' }

interface DashboardTab {
  label: string
  to?: string
  icon?: string
  iconClass?: string
  /** Só gerência: o corretor não vê (modelo `corretores/dashboard`). */
  managementOnly?: boolean
}

const DASHBOARD_TABS: DashboardTab[] = [
  { label: 'Visão Geral', to: 'visao-geral' },
  { label: 'Meu Funil', to: 'meu-funil' },
  { label: 'Performance do Dia', to: 'performance-do-dia', icon: 'bolt', iconClass: 'text-accent' },
  { label: 'Painel do Gerente', to: 'painel-do-gerente', managementOnly: true },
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

  useEffect(() => {
    let isCancelled = false

    fetchDashboardData()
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
  }, [reloadKey])

  function handleRetry() {
    setIsLoading(true)
    setLoadError(null)
    setReloadKey((key) => key + 1)
  }

  const context: DashboardContextValue | null = data ? { data, period, setPeriod } : null

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <nav
          aria-label="Visões do Dashboard"
          className="inline-flex self-start flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-lowest/80 backdrop-blur-xl border border-light-outline-variant/50 shadow-sm"
        >
          {DASHBOARD_TABS.filter((tab) => !tab.managementOnly || !isBrokerView).map((tab) =>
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
        {isBrokerView && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-light-surface-container-lowest/85 border border-light-outline-variant/50 shadow-sm self-start xl:self-auto">
            <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">payments</span>
            <span className="font-body text-label-md font-semibold text-light-on-surface">Previsão de Receita</span>
          </div>
        )}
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
        <div className="flex items-center justify-center gap-2 py-16 text-light-on-surface-variant font-body text-body-md">
          <span className="material-symbols-outlined text-title-lg animate-spin" aria-hidden="true">
            progress_activity
          </span>
          Carregando dashboard...
        </div>
      )}

      {context && <Outlet context={context} />}
    </main>
  )
}

export default DashboardLayout
