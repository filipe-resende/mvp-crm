import { NavLink } from 'react-router'
import { headerButtonClass, headerPrimaryButtonClass } from './report-styles'

interface ReportsHeaderProps {
  isReady: boolean
  onRefresh: () => void
  onExportCsv: () => void
  /** Visão do corretor: sem o selo "Acesso Gerencial" e sem as abas dos relatórios gerenciais. */
  isBrokerView?: boolean
}

const modeBase = 'inline-flex items-center gap-2 px-3.5 py-2 rounded-sm font-body text-label-md transition-colors'
const modeActive = 'bg-light-primary text-light-on-primary shadow-sm'
const modeIdle = 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'

function ReportsHeader({ isReady, onRefresh, onExportCsv, isBrokerView = false }: ReportsHeaderProps) {
  return (
    <>
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
              Relatórios &amp; Inteligência Comercial
            </h1>
            {!isBrokerView && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm">
                <span className="material-symbols-outlined text-body-sm" aria-hidden="true">verified_user</span>
                <span>Acesso Gerencial</span>
              </span>
            )}
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-3xl text-pretty">
            {isBrokerView
              ? 'Acompanhamento do seu funil individual, ranking e métricas de atendimento'
              : 'Visão estratégica das etapas do pipeline, prazos, gargalos, alertas de perdas e performance da equipe'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          <button type="button" onClick={onRefresh} className={headerButtonClass}>
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">refresh</span>
            <span>Atualizar</span>
          </button>
          <button type="button" onClick={onExportCsv} disabled={!isReady} className={headerButtonClass}>
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">table_view</span>
            <span>Baixar CSV / Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!isReady}
            className={headerPrimaryButtonClass}
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">picture_as_pdf</span>
            <span>Baixar PDF Completo</span>
          </button>
        </div>
      </header>

      {!isBrokerView && (
        <nav
          aria-label="Tipo de relatório"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-lowest/80 backdrop-blur-xl border border-light-outline-variant/50 shadow-sm self-start print:hidden"
        >
          <NavLink
            to="/relatorios/gerenciais"
            className={({ isActive }) => `${modeBase} ${isActive ? modeActive : modeIdle}`}
          >
            <span>Relatórios Gerenciais (Pipeline, Gargalos &amp; Equipe)</span>
            <span className="px-1.5 py-0.5 rounded-full bg-accent text-light-on-surface font-body text-label-sm font-semibold">
              Novo
            </span>
          </NavLink>
          <NavLink
            to="/relatorios/classicos"
            className={({ isActive }) => `${modeBase} ${isActive ? modeActive : modeIdle}`}
          >
            <span>Relatórios Comerciais Clássicos (Funil 14, Origens &amp; Regiões)</span>
          </NavLink>
        </nav>
      )}
    </>
  )
}

export default ReportsHeader
