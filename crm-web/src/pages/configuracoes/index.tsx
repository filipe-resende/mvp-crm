import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import type { SettingsContextValue } from '@/components/settings/settings-context'
import { isBrokerUser } from '@/services/session.service'
import BrokerSettingsPage from './corretor'

const SETTINGS_TABS = [
  { label: 'Geral & Integrações', to: 'geral', icon: 'tune' },
  { label: 'Origens de Leads', to: 'origens', icon: 'share' },
]

const tabBase =
  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm font-body text-label-md transition-colors duration-150 ease-out'
const tabActive = 'bg-light-primary text-light-on-primary shadow-sm'
const tabIdle =
  'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'

function SettingsLayout() {
  const [reloadKey, setReloadKey] = useState(0)
  const context: SettingsContextValue = { reloadKey }

  // Corretor: só as configurações da própria conta (as abas do sistema são da gerência).
  if (isBrokerUser()) return <BrokerSettingsPage />

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">Configurações do Sistema</h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm">
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">lock</span>
              <span>Acesso Restrito</span>
            </span>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-3xl text-pretty">
            Gestão centralizada de credenciais, senhas, contas de usuário e políticas de segurança da plataforma MVP
            CRM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-surface-container-lowest/85 border border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-container-low font-body text-label-md shadow-sm transition-colors"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">refresh</span>
            <span>Atualizar Dados</span>
          </button>
          <Link
            to="/equipe"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary hover:opacity-90 font-body text-label-md shadow-sm transition-opacity"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">groups</span>
            <span>Ir para Gestão de Equipe</span>
          </Link>
        </div>
      </header>

      <nav
        aria-label="Abas de Configurações"
        className="inline-flex self-start flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-lowest/80 backdrop-blur-xl border border-light-outline-variant/50 shadow-sm"
      >
        {SETTINGS_TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) => `${tabBase} ${isActive ? tabActive : tabIdle}`}
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">{tab.icon}</span>
            <span>{tab.label}</span>
          </NavLink>
        ))}
      </nav>

      <Outlet context={context} />
    </main>
  )
}

export default SettingsLayout
