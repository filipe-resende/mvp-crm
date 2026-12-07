import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import AppLayout from './components/layout/app-layout'
import AgendaPage from './pages/agenda'
import GeracaoDemandaPage from './pages/geracao-demanda'
import LancamentosPage from './pages/lancamentos'
import PropostasComerciaisPage from './pages/propostas-comerciais'
import MontadorPropostaPage from './pages/propostas-comerciais/montador'
import RequireAuth from './components/require-auth'
import SettingsLayout from './pages/configuracoes'
import GeneralSettingsPage from './pages/configuracoes/geral'
import OriginSettingsPage from './pages/configuracoes/origens'
import CreateLeadPage from './pages/criar-lead'
import DashboardLayout from './pages/dashboard'
import DashboardFunnelPage from './pages/dashboard/meu-funil'
import DashboardManagerPage from './pages/dashboard/painel-do-gerente'
import DashboardPerformancePage from './pages/dashboard/performance-do-dia'
import DashboardOverviewPage from './pages/dashboard/visao-geral'
import TeamPage from './pages/equipe'
import ImportPage from './pages/importar'
import LoginPage from './pages/login'
import PipelinePage from './pages/pipeline'
import ClassicReportsPage from './pages/relatorios/classicos'
import ManagerReportsPage from './pages/relatorios/gerenciais'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route path="/pipeline" element={<PipelinePage />} />
          <Route path="/dashboard" element={<DashboardLayout />}>
            <Route index element={<Navigate to="visao-geral" replace />} />
            <Route path="visao-geral" element={<DashboardOverviewPage />} />
            <Route path="meu-funil" element={<DashboardFunnelPage />} />
            <Route path="performance-do-dia" element={<DashboardPerformancePage />} />
            <Route path="painel-do-gerente" element={<DashboardManagerPage />} />
          </Route>
          <Route path="/importar" element={<ImportPage />} />
          <Route path="/relatorios" element={<Navigate to="/relatorios/gerenciais" replace />} />
          <Route path="/relatorios/gerenciais" element={<ManagerReportsPage />} />
          <Route path="/relatorios/classicos" element={<ClassicReportsPage />} />
          <Route path="/leads/novo" element={<CreateLeadPage />} />
          <Route path="/agenda" element={<AgendaPage />} />
          <Route path="/geracao-demanda" element={<GeracaoDemandaPage />} />
          <Route path="/lancamentos" element={<LancamentosPage />} />
          <Route path="/propostas-comerciais" element={<PropostasComerciaisPage />} />
          <Route path="/propostas-comerciais/nova" element={<MontadorPropostaPage />} />
          <Route path="/propostas-comerciais/:id/editar" element={<MontadorPropostaPage />} />
          <Route path="/equipe" element={<TeamPage />} />
          <Route path="/configuracoes" element={<SettingsLayout />}>
            <Route index element={<Navigate to="geral" replace />} />
            <Route path="geral" element={<GeneralSettingsPage />} />
            <Route path="origens" element={<OriginSettingsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/pipeline" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
