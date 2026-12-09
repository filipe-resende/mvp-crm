import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import PendingReturnsPopover, { PENDING_RETURNS_ID } from '@/components/agenda/pending-returns-popover'
import { fetchPendingReturns } from '@/services/agenda.service'
import TeamFocusSelect from '@/components/layout/team-focus-select'
import NewLeadWatcher from '@/components/lead/new-lead-watcher'
import {
  clearSession,
  getAccess,
  getSession,
  getTeamFocus,
  isBrokerUser,
  seesAllTeams,
  subscribeTeamFocus,
} from '@/services/session.service'
import { getInitials } from '@/utils/format'

interface NavItem {
  label: string
  icon: string
  to?: string
  badge?: number
  /** Só gerência: some do menu do corretor (modelos de `pages_models/corretores`). */
  managementOnly?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Pipeline', icon: 'view_kanban', to: '/pipeline', badge: 42 },
  { label: 'Dashboard', icon: 'dashboard', to: '/dashboard' },
  { label: 'Relatórios', icon: 'assessment', to: '/relatorios' },
  // Itens sem `to` ainda não têm tela: aparecem no menu como "Em breve".
  { label: 'Geração de Demanda', icon: 'calculate', to: '/geracao-demanda' },
  { label: 'Armazenamento', icon: 'folder_open', to: '/armazenamento' },
  { label: 'Agenda', icon: 'event_available', to: '/agenda' },
  { label: 'Propostas Comerciais', icon: 'description', to: '/propostas-comerciais' },
  { label: 'Lançamentos', icon: 'apartment', to: '/lancamentos', managementOnly: true },
  { label: 'Equipe de Corretores', icon: 'groups', to: '/equipe', managementOnly: true },
  { label: 'Importar Leads (CSV)', icon: 'upload_file', to: '/importar', managementOnly: true },
  { label: 'Configurações', icon: 'settings', to: '/configuracoes' },
]

const navItemBase =
  'w-full flex items-center justify-between gap-2.5 px-5 py-1.5 rounded-none transition-colors duration-150 ease-out'
const navItemIdle =
  'text-light-on-surface-variant hover:bg-light-surface-container-lowest/80 hover:text-light-on-surface'
const navItemActive = 'bg-light-primary text-light-on-primary shadow-sm'

function BrandMark({ size }: { size: 'sm' | 'md' }) {
  return (
    <div
      className={`${size === 'sm' ? 'w-9 h-9' : 'w-10 h-10'} rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shadow-sm shrink-0`}
    >
      <svg
        className="w-5 h-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path
          d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}

function NavItemContent({ item, isActive }: { item: NavItem; isActive: boolean }) {
  return (
    <>
      <span className="flex items-center gap-2.5">
        <span
          className={`material-symbols-outlined text-title-lg${isActive ? ' icon-filled' : ''}`}
          aria-hidden="true"
        >
          {item.icon}
        </span>
        <span className="font-body text-label-lg">{item.label}</span>
      </span>
      {item.badge !== undefined && (
        <span
          className={`inline-flex items-center justify-center min-w-[24px] h-5 px-1.5 rounded-full tabular-nums ${
            isActive
              ? 'bg-light-on-primary/20 text-light-on-primary'
              : 'bg-light-surface-variant text-light-on-surface-variant'
          }`}
        >
          <span className="font-body text-label-md">{item.badge}</span>
        </span>
      )}
    </>
  )
}

function AppLayout() {
  const navigate = useNavigate()
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isReturnsOpen, setIsReturnsOpen] = useState(false)
  const closeReturns = useCallback(() => setIsReturnsOpen(false), [])
  const location = useLocation()
  const [pendingReturns, setPendingReturns] = useState<number | null>(null)

  // Contador do ícone de calendário: recarregado ao trocar de tela e ao fechar o painel (a Agenda pode ter criado
  // ou concluído retornos). Com o painel aberto, quem atualiza é o próprio painel (`onRemainingChange`).
  useEffect(() => {
    if (isReturnsOpen) return
    let isCancelled = false
    fetchPendingReturns()
      .then((items) => {
        if (!isCancelled) setPendingReturns(items.length)
      })
      .catch(() => {
        if (!isCancelled) setPendingReturns(null)
      })
    return () => {
      isCancelled = true
    }
  }, [location.pathname, isReturnsOpen])
  const user = getSession()
  const brokerId = getAccess()?.brokerId ?? null
  // Trocar a equipe em foco recarrega a tela atual com os dados da equipe escolhida.
  const teamFocus = useSyncExternalStore(subscribeTeamFocus, getTeamFocus)
  const userName = user?.name ?? 'Usuário'
  const userRole = user?.role ?? ''

  function handleLogout() {
    clearSession()
    navigate('/login', { replace: true })
  }

  return (
    <div className="relative min-h-screen flex flex-col lg:flex-row overflow-x-clip bg-light-background">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <div className="absolute -top-32 -left-24 w-[520px] h-[520px] rounded-full bg-light-primary-container/15 blur-3xl" />
        <div className="absolute top-1/4 right-0 w-[460px] h-[460px] rounded-full bg-accent/10 blur-3xl" />
        <div className="absolute -bottom-32 left-1/3 w-[540px] h-[540px] rounded-full bg-light-surface-variant/60 blur-3xl" />
      </div>

      <div className="lg:hidden print:hidden relative z-20 flex items-center justify-between px-4 py-3 bg-light-surface-container-lowest/80 backdrop-blur-xl border-b border-light-outline-variant/40">
        <div className="flex items-center gap-2.5">
          <BrandMark size="sm" />
          <div className="flex flex-col">
            <span className="font-headline text-title-md text-light-on-surface leading-none">
              MVP CRM
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              CRM Imobiliário
            </span>
          </div>
        </div>
        <button
          type="button"
          aria-label={isSidebarOpen ? 'Fechar menu lateral' : 'Abrir menu lateral'}
          aria-expanded={isSidebarOpen}
          aria-controls="sidebar"
          onClick={() => setIsSidebarOpen((open) => !open)}
          className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-light-surface-container-lowest/80 border border-light-outline-variant/50 text-light-on-surface"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            {isSidebarOpen ? 'close' : 'menu'}
          </span>
        </button>
      </div>

      <aside
        id="sidebar"
        className={`${isSidebarOpen ? 'flex' : 'hidden'} lg:flex print:hidden flex-col justify-between w-full lg:w-64 shrink-0 lg:min-h-screen lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto relative z-20 p-5 bg-light-surface-container-lowest/70 backdrop-blur-xl border-r border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/30`}
      >
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3 pb-4 border-b border-light-outline-variant/40">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-9 h-9 rounded-full shrink-0 border border-light-outline-variant/50 bg-light-primary-container text-light-on-primary inline-flex items-center justify-center font-body text-label-md"
                >
                  {getInitials(userName)}
                </span>
                <div className="min-w-0 flex flex-col">
                  <span className="font-body text-title-md text-light-on-surface truncate">
                    {userName}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                    {userRole}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label={
                    pendingReturns
                      ? `Retornos Pendentes (${pendingReturns} em aberto)`
                      : 'Retornos Pendentes'
                  }
                  aria-expanded={isReturnsOpen}
                  aria-controls={PENDING_RETURNS_ID}
                  onClick={() => setIsReturnsOpen((open) => !open)}
                  className={`relative w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors ${
                    isReturnsOpen
                      ? 'bg-light-primary text-light-on-primary shadow-md ring-2 ring-light-primary/25'
                      : 'bg-light-surface-container-lowest/80 border border-light-outline-variant/50 text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-variant/60'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-title-md${isReturnsOpen ? ' icon-filled' : ''}`}
                    aria-hidden="true"
                  >
                    calendar_today
                  </span>
                  {pendingReturns !== null && pendingReturns > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-light-error text-light-on-error ring-2 ring-light-surface-container-lowest inline-flex items-center justify-center font-body text-[10px] font-semibold leading-none tabular-nums"
                    >
                      {pendingReturns > 99 ? '99+' : pendingReturns}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Notificações"
                  className="relative w-8 h-8 rounded-full bg-light-surface-container-lowest/80 border border-light-outline-variant/50 text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-variant/60 inline-flex items-center justify-center transition-colors"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    notifications
                  </span>
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent" />
                </button>
              </div>
            </div>
            {seesAllTeams() && <TeamFocusSelect />}
            <div
              role="status"
              className="flex items-start gap-2.5 px-3 py-2.5 rounded-md bg-warning-container/50 border border-warning/40 text-on-warning-container"
            >
              <span
                className="material-symbols-outlined text-title-md text-on-warning-container shrink-0 mt-0.5"
                aria-hidden="true"
              >
                notifications_active
              </span>
              <div className="min-w-0 flex flex-col gap-0.5">
                <span className="font-body text-label-sm font-semibold uppercase tracking-wide">
                  Aviso Urgente
                </span>
                <p className="font-body text-body-sm leading-snug">
                  3 leads quentes aguardam retorno há mais de 2h.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 -mx-5">
            <NavLink
              to="/leads/novo"
              onClick={() => setIsSidebarOpen(false)}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-none bg-accent text-light-on-surface font-body text-label-lg font-semibold shadow-sm hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                person_add
              </span>
              <span>Criar Lead</span>
            </NavLink>

            <nav aria-label="Menu principal" className="flex flex-col gap-0.5">
              {NAV_ITEMS.filter((item) => !item.managementOnly || !isBrokerUser()).map((item) =>
                item.to ? (
                  <NavLink
                    key={item.label}
                    to={item.to}
                    onClick={() => setIsSidebarOpen(false)}
                    className={({ isActive }) =>
                      `${navItemBase} ${isActive ? navItemActive : navItemIdle}`
                    }
                  >
                    {({ isActive }) => (
                      <NavItemContent item={item} isActive={isActive} />
                    )}
                  </NavLink>
                ) : (
                  <button
                    key={item.label}
                    type="button"
                    title="Em breve"
                    className={`${navItemBase} ${navItemIdle}`}
                  >
                    <NavItemContent item={item} isActive={false} />
                  </button>
                ),
              )}
            </nav>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-light-outline-variant/40 flex flex-col gap-3">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/50 text-light-on-surface-variant hover:bg-light-error-container hover:text-light-on-error-container hover:border-light-error/30 font-body text-label-md transition-colors"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              logout
            </span>
            <span>Sair da conta</span>
          </button>
          <div className="flex items-center gap-3 px-2">
            <BrandMark size="md" />
            <div className="flex flex-col">
              <span className="font-headline text-title-lg text-light-on-surface tracking-tight">
                MVP CRM
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                CRM Imobiliário
              </span>
            </div>
          </div>
        </div>
      </aside>

      <Outlet key={teamFocus ?? 'todas'} />

      {isReturnsOpen && <PendingReturnsPopover onClose={closeReturns} onRemainingChange={setPendingReturns} />}

      {/* Corretor: alerta de lead novo (roleta do dia ou encaminhamento) em qualquer tela. */}
      {isBrokerUser() && brokerId && <NewLeadWatcher brokerId={brokerId} />}
    </div>
  )
}

export default AppLayout
