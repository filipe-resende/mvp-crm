import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import PendingReturnsPopover, { PENDING_RETURNS_ID } from '@/components/agenda/pending-returns-popover'
import { fetchPendingReturns } from '@/services/agenda.service'
import NewLeadWatcher, { LEADS_CHANGED_EVENT } from '@/components/lead/new-lead-watcher'
import { fetchPipelineLeadCount } from '@/services/pipeline.service'
import { clearSession, getAccess, getSession, isBrokerUser } from '@/services/session.service'
import { getInitials } from '@/utils/format'
import MvpLogo from '@/components/brand/mvp-logo'

interface NavItem {
  label: string
  icon: string
  to?: string
  badge?: number
  /** Só gerência: some do menu do corretor (modelos de `pages_models/corretores`). */
  managementOnly?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Pipeline', icon: 'view_kanban', to: '/pipeline' },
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

// Menu na coluna azul-marinho: o item ativo ganha o fio vermelho vertical do logo (MVP|BH).
const navItemBase =
  'relative w-full flex items-center justify-between gap-2.5 px-5 py-2 transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white'
const navItemIdle = 'text-white/70 hover:bg-white/5 hover:text-white'
const navItemActive =
  'bg-white/10 text-white before:absolute before:left-0 before:inset-y-1.5 before:w-[3px] before:bg-accent'

/** Logo + nome do sistema, separados pelo fio vermelho vertical (o mesmo "|" do MVP|BH). */
function BrandLockup({ size }: { size: 'sm' | 'md' }) {
  return (
    <div className="flex items-center gap-3">
      <MvpLogo className={size === 'sm' ? 'w-9 h-9' : 'w-11 h-11'} title="MVP BH" />
      <span aria-hidden="true" className={`w-[2px] bg-accent ${size === 'sm' ? 'h-7' : 'h-9'}`} />
      <div className="flex flex-col">
        <span className={`font-headline text-white leading-none ${size === 'sm' ? 'text-title-md' : 'text-title-lg'}`}>
          MVP CRM
        </span>
        <span className="font-body text-body-sm text-white/60 mt-1">CRM Imobiliário</span>
      </div>
    </div>
  )
}

const COLLAPSED_KEY = 'mvp-crm:sidebar-collapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

/** Menu recolhido (só no computador): faixa de ícones; o nome do item vira dica e texto para leitor de tela. */
function NavItemContent({ item, isActive, isCollapsed }: { item: NavItem; isActive: boolean; isCollapsed: boolean }) {
  return (
    <>
      <span className="relative flex items-center gap-2.5">
        <span className={`material-symbols-outlined text-title-lg${isActive ? ' icon-filled' : ''}`} aria-hidden="true">
          {item.icon}
        </span>
        <span
          className={`font-body text-label-lg${isActive ? ' font-semibold' : ''}${isCollapsed ? ' lg:sr-only' : ''}`}
        >
          {item.label}
        </span>
        {item.badge !== undefined && isCollapsed && (
          <span
            aria-hidden="true"
            className="hidden lg:inline-flex absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-white ring-2 ring-ink items-center justify-center font-body text-[10px] font-semibold leading-none tabular-nums"
          >
            {item.badge > 99 ? '99+' : item.badge}
          </span>
        )}
      </span>
      {item.badge !== undefined && (
        <span
          className={`inline-flex items-center justify-center min-w-[24px] h-5 px-1.5 rounded-full tabular-nums ${
            isActive ? 'bg-accent text-white' : 'bg-white/10 text-white/80'
          }${isCollapsed ? ' lg:hidden' : ''}`}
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
  // Computador: menu lateral recolhido em faixa de ícones (lembrado no navegador). No celular não se aplica.
  const [isCollapsed, setIsCollapsed] = useState(readCollapsed)
  const hideCollapsed = isCollapsed ? 'lg:hidden' : ''

  function toggleCollapsed() {
    setIsCollapsed((collapsed) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, collapsed ? '0' : '1')
      } catch {
        // Sem armazenamento (modo privado): vale só nesta visita.
      }
      return !collapsed
    })
  }
  const [isReturnsOpen, setIsReturnsOpen] = useState(false)
  const closeReturns = useCallback(() => setIsReturnsOpen(false), [])
  const location = useLocation()
  const [pendingReturns, setPendingReturns] = useState<number | null>(null)
  /** Leads no pipeline de quem está logado (contador do item "Pipeline" do menu). */
  const [pipelineCount, setPipelineCount] = useState<number | undefined>(undefined)

  // Recarregado ao trocar de tela, quando os leads mudam (alerta, roleta) e a cada minuto (roleta, importação).
  useEffect(() => {
    let isCancelled = false
    function load() {
      fetchPipelineLeadCount(isBrokerUser())
        .then((count) => {
          if (!isCancelled) setPipelineCount(count)
        })
        .catch(() => {
          // Sem a API: o menu fica sem o contador até a próxima tentativa.
        })
    }
    load()
    const timer = window.setInterval(load, 60_000)
    window.addEventListener(LEADS_CHANGED_EVENT, load)
    return () => {
      isCancelled = true
      window.clearInterval(timer)
      window.removeEventListener(LEADS_CHANGED_EVENT, load)
    }
  }, [location.pathname])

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
  const userName = user?.name ?? 'Usuário'
  const userRole = user?.role ?? ''

  function handleLogout() {
    clearSession()
    navigate('/login', { replace: true })
  }

  return (
    <div className="relative min-h-screen flex flex-col lg:flex-row overflow-x-clip bg-light-background">
      <div className="lg:hidden print:hidden relative z-20 flex items-center justify-between px-4 py-3 bg-ink text-white">
        <BrandLockup size="sm" />
        <button
          type="button"
          aria-label={isSidebarOpen ? 'Fechar menu lateral' : 'Abrir menu lateral'}
          aria-expanded={isSidebarOpen}
          aria-controls="sidebar"
          onClick={() => setIsSidebarOpen((open) => !open)}
          className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-white/10 border border-white/15 text-white hover:bg-white/20 transition-colors"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            {isSidebarOpen ? 'close' : 'menu'}
          </span>
        </button>
      </div>

      {/* Menu + aba de ocultar: a aba fica fora do <aside> (que rola) para não ser cortada. */}
      <div className="relative z-20 shrink-0 print:hidden lg:sticky lg:top-0 lg:h-screen">
        <aside
          id="sidebar"
          className={`${isSidebarOpen ? 'flex' : 'hidden'} lg:flex flex-col justify-between w-full h-full lg:overflow-y-auto lg:overflow-x-hidden p-5 bg-ink transition-[width,padding] duration-200 ease-out motion-reduce:transition-none ${isCollapsed ? 'lg:w-[72px] lg:px-3 lg:[scrollbar-width:none]' : 'lg:w-64'} text-white [scrollbar-color:rgb(255_255_255/0.2)_transparent] [scrollbar-width:thin]`}
        >
          <div className="flex flex-col gap-6">
            <div className="hidden lg:flex items-center justify-center pt-1">
              {isCollapsed ? <MvpLogo className="w-11 h-11" title="MVP BH" /> : <BrandLockup size="md" />}
            </div>

            <div className="flex flex-col gap-3 pb-5 border-b border-white/10">
              <div className={`flex items-center justify-between gap-2 ${isCollapsed ? 'lg:flex-col' : ''}`}>
                <div
                  className="flex items-center gap-2.5 min-w-0"
                  title={isCollapsed ? `${userName} · ${userRole}` : undefined}
                >
                  <span
                    aria-hidden="true"
                    className="w-9 h-9 rounded-full shrink-0 bg-white/10 ring-1 ring-white/15 text-white inline-flex items-center justify-center font-body text-label-md font-semibold"
                  >
                    {getInitials(userName)}
                  </span>
                  <div className={`min-w-0 flex flex-col ${hideCollapsed}`}>
                    <span className="font-body text-title-md text-white truncate">{userName}</span>
                    <span className="font-body text-body-sm text-white/60 truncate">{userRole}</span>
                  </div>
                </div>
                <div className={`flex items-center gap-1 shrink-0 ${isCollapsed ? 'lg:flex-col lg:gap-2' : ''}`}>
                  <button
                    type="button"
                    aria-label={
                      pendingReturns ? `Retornos Pendentes (${pendingReturns} em aberto)` : 'Retornos Pendentes'
                    }
                    aria-expanded={isReturnsOpen}
                    aria-controls={PENDING_RETURNS_ID}
                    onClick={() => setIsReturnsOpen((open) => !open)}
                    className={`relative w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors ${
                      isReturnsOpen
                        ? 'bg-white text-ink'
                        : 'bg-white/5 border border-white/15 text-white/75 hover:text-white hover:bg-white/10'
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
                        className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-light-error text-light-on-error ring-2 ring-ink inline-flex items-center justify-center font-body text-[10px] font-semibold leading-none tabular-nums"
                      >
                        {pendingReturns > 99 ? '99+' : pendingReturns}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label="Notificações"
                    className="relative w-8 h-8 rounded-full bg-white/5 border border-white/15 text-white/75 hover:text-white hover:bg-white/10 inline-flex items-center justify-center transition-colors"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      notifications
                    </span>
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent" />
                  </button>
                </div>
              </div>
              <div
                role="status"
                className={`flex items-start gap-2.5 pl-3 pr-2 py-2 border-l-2 border-accent bg-white/5 text-white ${hideCollapsed}`}
              >
                <span
                  className="material-symbols-outlined text-title-md text-accent icon-filled shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  notifications_active
                </span>
                <div className="min-w-0 flex flex-col gap-0.5">
                  <span className="font-body text-label-md font-semibold">Aviso urgente</span>
                  <p className="font-body text-body-sm leading-snug text-white/75">
                    3 leads quentes aguardam retorno há mais de 2h.
                  </p>
                </div>
              </div>
            </div>

            <div className={`flex flex-col gap-3 -mx-5 ${isCollapsed ? 'lg:-mx-3' : ''}`}>
              <NavLink
                to="/leads/novo"
                onClick={() => setIsSidebarOpen(false)}
                title={isCollapsed ? 'Criar lead' : undefined}
                className={`mx-5 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-accent text-white font-body text-label-lg font-semibold hover:bg-light-secondary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${isCollapsed ? 'lg:mx-3 lg:px-0' : ''}`}
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  person_add
                </span>
                <span className={isCollapsed ? 'lg:sr-only' : ''}>Criar lead</span>
              </NavLink>

              <nav aria-label="Menu principal" className="flex flex-col gap-0.5">
                {NAV_ITEMS.filter((item) => !item.managementOnly || !isBrokerUser())
                  .map((item) => (item.to === '/pipeline' ? { ...item, badge: pipelineCount } : item))
                  .map((item) =>
                    item.to ? (
                      <NavLink
                        key={item.label}
                        to={item.to}
                        onClick={() => setIsSidebarOpen(false)}
                        title={isCollapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          `${navItemBase} ${isActive ? navItemActive : navItemIdle}${isCollapsed ? ' lg:justify-center lg:px-0' : ''}`
                        }
                      >
                        {({ isActive }) => <NavItemContent item={item} isActive={isActive} isCollapsed={isCollapsed} />}
                      </NavLink>
                    ) : (
                      <button
                        key={item.label}
                        type="button"
                        title="Em breve"
                        className={`${navItemBase} ${navItemIdle}${isCollapsed ? ' lg:justify-center lg:px-0' : ''}`}
                      >
                        <NavItemContent item={item} isActive={false} isCollapsed={isCollapsed} />
                      </button>
                    ),
                  )}
              </nav>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 flex flex-col gap-3">
            <button
              type="button"
              onClick={handleLogout}
              title={isCollapsed ? 'Sair da conta' : undefined}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-white/15 text-white/75 hover:bg-white/10 hover:text-white font-body text-label-md transition-colors"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                logout
              </span>
              <span className={isCollapsed ? 'lg:sr-only' : ''}>Sair da conta</span>
            </button>
          </div>
        </aside>

        {/* Aba na borda do menu, alinhada ao centro do logo (só no computador); fina para caber na margem da página. */}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-controls="sidebar"
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? 'Mostrar menu lateral' : 'Ocultar menu lateral'}
          title={isCollapsed ? 'Mostrar menu lateral' : 'Ocultar menu lateral'}
          className="hidden lg:inline-flex absolute top-[22px] left-full items-center justify-center w-4 h-12 -ml-px rounded-r-full bg-ink text-white/75 hover:text-white hover:w-5 transition-[width,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary"
        >
          <span className="material-symbols-outlined text-body-md -ml-1" aria-hidden="true">
            {isCollapsed ? 'chevron_right' : 'chevron_left'}
          </span>
        </button>
      </div>

      <Outlet />

      {isReturnsOpen && <PendingReturnsPopover onClose={closeReturns} onRemainingChange={setPendingReturns} />}

      {/* Corretor: alerta de lead novo (roleta do dia ou encaminhamento) em qualquer tela. */}
      {isBrokerUser() && brokerId && <NewLeadWatcher brokerId={brokerId} />}
    </div>
  )
}

export default AppLayout
