import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiGet } from '@/services/api'
import { fetchDashboardData, type DashboardData } from '@/services/dashboard.service'
import { fetchLeadsReceived } from '@/services/leads-received.service'
import { fetchLeadHistory } from '@/services/manager.service'
import { fetchPerformanceData, type PerformanceData } from '@/services/performance.service'
import { getAccess, getSession, isBrokerUser, seesAllTeams, type SessionAccess } from '@/services/session.service'
import {
  BROKERS,
  brokerDailyMetric,
  dailyMetric,
  historyEntry,
  ORIGINS,
  queueItem,
  STAGES,
} from '@/test/factories'
import DashboardLayout from './index'
import DashboardFunnelPage from './meu-funil'
import DashboardLeadsReceivedPage from './leads-recebidos'
import DashboardManagerPage from './painel-do-gerente'
import DashboardTeamRankingPage from './ranking-equipes'
import DashboardPerformancePage from './performance-do-dia'
import DashboardOverviewPage from './visao-geral'

// Só a camada de API e a sessão são simuladas: layout, abas, filtros e cálculos rodam de verdade.
vi.mock('@/services/dashboard.service', () => ({ fetchDashboardData: vi.fn() }))
vi.mock('@/services/leads-received.service', () => ({ fetchLeadsReceived: vi.fn() }))
vi.mock('@/services/manager.service', () => ({ fetchLeadHistory: vi.fn() }))
vi.mock('@/services/performance.service', () => ({
  fetchPerformanceData: vi.fn(),
  setQueueItemCompletion: vi.fn(),
  registerContact: vi.fn(),
}))
vi.mock('@/services/api', () => ({ apiGet: vi.fn() }))
vi.mock('@/services/session.service', () => ({
  getAccess: vi.fn(),
  getSession: vi.fn(),
  isBrokerUser: vi.fn(),
  seesAllTeams: vi.fn(),
}))

const MANAGER: SessionAccess = { accountId: '9', role: 'gerente', teamId: '9', brokerId: 'laura-muniz', seesAllTeams: false }
const REGIONAL: SessionAccess = { accountId: '2', role: 'gerente-regional', teamId: null, brokerId: null, seesAllTeams: true }
const BROKER: SessionAccess = { accountId: '1', role: 'corretor', teamId: '9', brokerId: 'arthur-amaral', seesAllTeams: false }

function signInAs(access: SessionAccess) {
  vi.mocked(getAccess).mockReturnValue(access)
  vi.mocked(getSession).mockReturnValue({ name: 'Usuário Teste', role: access.role } as ReturnType<typeof getSession>)
  vi.mocked(isBrokerUser).mockReturnValue(access.role === 'corretor')
  vi.mocked(seesAllTeams).mockReturnValue(access.seesAllTeams)
}

/** Dezembro/2026: 10 leads da equipe, 1 venda; por corretor, Arthur 6, Laura 4 e Vitor (equipe 15) 5. */
const DATA: DashboardData = {
  daily: [
    dailyMetric({
      date: '2026-12-09',
      leadsReceived: 10,
      hotLeads: 3,
      stagePassages: { 'conversa-iniciada': 5, 'visita-realizada': 5, 'proposta-apresentada': 2, 'venda-concluida': 1 },
      originLeads: { 'meta-ads': 8, indicacao: 2 },
    }),
  ],
  brokerDaily: [
    brokerDailyMetric({
      brokerId: 'arthur-amaral',
      date: '2026-12-09',
      leadsReceived: 6,
      stagePassages: { 'conversa-iniciada': 3, 'visita-realizada': 2, 'venda-concluida': 1 },
    }),
    brokerDailyMetric({
      brokerId: 'laura-muniz',
      date: '2026-12-09',
      leadsReceived: 4,
      stagePassages: { 'visita-realizada': 3 },
    }),
    brokerDailyMetric({ brokerId: 'vitor-oliveira', date: '2026-12-09', leadsReceived: 5 }),
  ],
  stages: STAGES,
  origins: ORIGINS,
  brokers: BROKERS,
}

const TEAMS = [
  { id: '9', name: 'Equipe Laura' },
  { id: '15', name: 'Equipe Mikaelly' },
]

function renderDashboard(tab: string) {
  return render(
    <MemoryRouter initialEntries={[`/dashboard/${tab}`]}>
      <Routes>
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route path="visao-geral" element={<DashboardOverviewPage />} />
          <Route path="meu-funil" element={<DashboardFunnelPage />} />
          <Route path="performance-do-dia" element={<DashboardPerformancePage />} />
          <Route path="painel-do-gerente" element={<DashboardManagerPage />} />
          <Route path="ranking-equipes" element={<DashboardTeamRankingPage />} />
          <Route path="leads-recebidos" element={<DashboardLeadsReceivedPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

/** Valor do card de indicador pelo título. */
async function kpi(title: string): Promise<HTMLElement> {
  const heading = await screen.findByRole('heading', { name: title })
  const card = heading.closest('article') ?? heading.parentElement?.parentElement
  if (!card) throw new Error(`Card ${title} não encontrado`)
  return card as HTMLElement
}

const brokerSelect = () => screen.getByRole('combobox', { name: 'Corretor' })
const teamSelect = () => screen.getByRole('combobox', { name: 'Equipe' })

beforeEach(() => {
  vi.mocked(fetchDashboardData).mockResolvedValue(DATA)
  vi.mocked(apiGet).mockResolvedValue(TEAMS)
})

describe('Dashboard: abas e carregamento', () => {
  it('gerência vê as 5 abas', async () => {
    signInAs(MANAGER)
    renderDashboard('visao-geral')

    const nav = await screen.findByRole('navigation', { name: 'Visões do Dashboard' })
    const links = within(nav).getAllByRole('link')
    // Nome acessível: sem o ícone decorativo.
    expect(links).toHaveLength(5)
    for (const name of ['Visão Geral', 'Meu Funil', 'Performance do Dia', 'Painel do Gerente', 'Ranking de Equipes']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument()
    }
  })

  it('o corretor não vê o Painel do Gerente', async () => {
    signInAs(BROKER)
    renderDashboard('visao-geral')

    const nav = await screen.findByRole('navigation', { name: 'Visões do Dashboard' })
    expect(within(nav).queryByRole('link', { name: /Painel do Gerente/ })).not.toBeInTheDocument()
    expect(within(nav).getAllByRole('link')).toHaveLength(4)
  })

  it('falha da API mostra o aviso e "Tentar novamente" busca de novo', async () => {
    signInAs(MANAGER)
    vi.mocked(fetchDashboardData).mockRejectedValueOnce(new Error('offline'))
    const user = userEvent.setup()
    renderDashboard('visao-geral')

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o dashboard')
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(await kpi('Leads totais')).toHaveTextContent('10')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(fetchDashboardData).toHaveBeenCalledTimes(2)
  })
})

describe('Visão Geral', () => {
  it('mostra os indicadores do período', async () => {
    signInAs(MANAGER)
    renderDashboard('visao-geral')

    expect(await kpi('Leads totais')).toHaveTextContent('10')
    expect(await kpi('Leads totais')).toHaveTextContent('9 em andamento')
    expect(await kpi('Vendas concluídas')).toHaveTextContent('1')
    expect(await kpi('Taxa de conversão geral')).toHaveTextContent('10,0%')
    expect(await kpi('Em proposta/negociação')).toHaveTextContent('3 leads quentes')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('10 leads no funil')
  })

  it('o período aplicado recalcula os números', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    renderDashboard('visao-geral')
    await kpi('Leads totais')

    fireEvent.change(screen.getByLabelText(/^De/), { target: { value: '2026-12-10' } })
    fireEvent.change(screen.getByLabelText(/^Até/), { target: { value: '2026-12-31' } })
    await user.click(screen.getByRole('button', { name: /Aplicar/ }))

    expect(await kpi('Leads totais')).toHaveTextContent(/^Leads totais.*0/)
    expect(screen.getByText('Nenhum lead recebido no período selecionado.')).toBeInTheDocument()
  })

  it('gerente filtra por qualquer equipe e corretor, e o diário vem filtrado da API', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    renderDashboard('visao-geral')
    await screen.findByRole('option', { name: 'Equipe Mikaelly' })

    await user.selectOptions(teamSelect(), '15')
    expect(fetchDashboardData).toHaveBeenLastCalledWith({ teamId: '15', brokerId: '' })

    await user.selectOptions(teamSelect(), '')
    await user.selectOptions(brokerSelect(), 'laura-muniz')
    expect(fetchDashboardData).toHaveBeenLastCalledWith({ teamId: '', brokerId: 'laura-muniz' })
  })

  it('quem vê todas as equipes filtra por equipe e depois por corretor da equipe', async () => {
    signInAs(REGIONAL)
    const user = userEvent.setup()
    renderDashboard('visao-geral')
    await screen.findByRole('option', { name: 'Equipe Mikaelly' })

    await user.selectOptions(teamSelect(), '15')
    expect(fetchDashboardData).toHaveBeenLastCalledWith({ teamId: '15', brokerId: '' })
    expect(within(brokerSelect()).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Todos os corretores',
      'Vitor Oliveira',
    ])

    await user.selectOptions(brokerSelect(), 'vitor-oliveira')
    expect(fetchDashboardData).toHaveBeenLastCalledWith({ teamId: '15', brokerId: 'vitor-oliveira' })
  })

  it('o corretor começa nos números dele e pode ver todas as equipes', async () => {
    signInAs(BROKER)
    const user = userEvent.setup()
    renderDashboard('visao-geral')
    await kpi('Leads totais')

    expect(fetchDashboardData).toHaveBeenCalledWith({ teamId: '', brokerId: 'arthur-amaral' })
    expect(brokerSelect()).toHaveValue('arthur-amaral')

    await user.selectOptions(brokerSelect(), '')
    expect(fetchDashboardData).toHaveBeenLastCalledWith({ teamId: '', brokerId: '' })

    await screen.findByRole('option', { name: 'Equipe Mikaelly' })
    await user.selectOptions(teamSelect(), '15')
    expect(fetchDashboardData).toHaveBeenLastCalledWith({ teamId: '15', brokerId: '' })
  })
})

describe('Meu Funil', () => {
  it('gerência sem corretor: funil de toda a equipe', async () => {
    signInAs(MANAGER)
    renderDashboard('meu-funil')

    const title = await screen.findByRole('heading', { level: 1 })
    expect(title).toHaveTextContent('10 leads no funil')
    expect(title).toHaveTextContent('Toda a equipe (Funil de Gestor)')
  })

  it('gerência escolhe o corretor: funil dele, pelo diário por corretor', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    renderDashboard('meu-funil')
    await screen.findByRole('heading', { level: 1 })

    await user.selectOptions(brokerSelect(), 'arthur-amaral')

    const title = screen.getByRole('heading', { level: 1 })
    expect(title).toHaveTextContent('6 leads no funil')
    expect(title).toHaveTextContent('Arthur Amaral')
    expect(screen.getByRole('heading', { name: 'Funil de Arthur Amaral' })).toBeInTheDocument()
  })

  it('o corretor começa no próprio funil e pode ver o de um colega de outra equipe', async () => {
    signInAs(BROKER)
    const user = userEvent.setup()
    renderDashboard('meu-funil')

    const title = await screen.findByRole('heading', { level: 1 })
    expect(title).toHaveTextContent('6 leads no funil')
    expect(screen.getByRole('heading', { name: 'Meu Funil' })).toBeInTheDocument()

    await user.selectOptions(brokerSelect(), 'vitor-oliveira')

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('5 leads no funil')
    expect(screen.getByRole('heading', { name: 'Funil de Vitor Oliveira' })).toBeInTheDocument()
  })
})

describe('Painel do Gerente', () => {
  const rankingNames = () => {
    const table = screen.getByRole('columnheader', { name: 'Diagnóstico' }).closest('table')
    if (!table) throw new Error('Ranking não encontrado')
    return within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.textContent ?? '')
  }

  beforeEach(() => {
    vi.mocked(fetchLeadHistory).mockResolvedValue([
      historyEntry({ id: 'a', brokerId: 'arthur-amaral', managerId: '9', createdAt: '2026-12-09T10:00:00-03:00' }),
      historyEntry({ id: 'v', brokerId: 'vitor-oliveira', managerId: '15', createdAt: '2026-12-09T10:00:00-03:00' }),
    ])
  })

  it('ranking com todos os corretores com movimento no período', async () => {
    signInAs(REGIONAL)
    renderDashboard('painel-do-gerente')
    await screen.findByRole('columnheader', { name: 'Diagnóstico' })

    const names = rankingNames()
    expect(names).toHaveLength(3)
    // Arthur vendeu: primeiro lugar.
    expect(names[0]).toContain('Arthur Amaral')
  })

  it('filtro de equipe limita o ranking aos corretores da equipe', async () => {
    signInAs(REGIONAL)
    const user = userEvent.setup()
    renderDashboard('painel-do-gerente')
    await screen.findByRole('option', { name: 'Equipe Laura' })
    await screen.findByRole('columnheader', { name: 'Diagnóstico' })

    await user.selectOptions(teamSelect(), '9')

    const names = rankingNames()
    expect(names).toHaveLength(2)
    expect(names.join(' ')).not.toContain('Vitor Oliveira')
  })

  it('filtro de corretor deixa só ele no ranking', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    renderDashboard('painel-do-gerente')
    await screen.findByRole('columnheader', { name: 'Diagnóstico' })

    await user.selectOptions(brokerSelect(), 'laura-muniz')

    const names = rankingNames()
    expect(names).toHaveLength(1)
    expect(names[0]).toContain('Laura Muniz')
  })

  it('falha ao carregar a base de leads mostra o aviso', async () => {
    signInAs(MANAGER)
    vi.mocked(fetchLeadHistory).mockRejectedValue(new Error('offline'))
    renderDashboard('painel-do-gerente')

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar a base de leads do painel')
  })
})

describe('Ranking de Equipes', () => {
  it('pódio, troféus e classificação de todas as equipes', async () => {
    signInAs(MANAGER)
    renderDashboard('ranking-equipes')

    const podium = await screen.findByRole('list', { name: 'Pódio' })
    const places = within(podium).getAllByRole('listitem')
    // Equipe Laura: 10 leads, 5 visitas, 1 venda. Equipe Mikaelly: 5 leads, sem visitas.
    expect(places).toHaveLength(2)
    expect(places[0]).toHaveTextContent('Equipe Laura')
    expect(places[0]).toHaveTextContent('1 venda em 5 visitas')
    expect(places[0]).toHaveTextContent('1 venda à frente da 2ª colocada')
    expect(places[1]).toHaveTextContent('Equipe Mikaelly')

    const awards = screen.getByRole('region', { name: 'Troféus do período' })
    expect(within(awards).getByRole('heading', { name: 'Melhor conversão visita → venda' }).parentElement).toHaveTextContent(
      'Equipe Laura20,0%',
    )

    const standings = screen.getByRole('region', { name: 'Classificação' })
    const rows = within(standings).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('Líder')
    expect(rows[1]).toHaveTextContent('faltam 1 venda')
  })

  it('o corretor também vê a aba', async () => {
    signInAs(BROKER)
    renderDashboard('ranking-equipes')

    expect(await screen.findByRole('link', { name: /Ranking de Equipes/ })).toBeInTheDocument()
    expect(await screen.findByRole('list', { name: 'Pódio' })).toBeInTheDocument()
  })
})

describe('Leads Recebidos', () => {
  it('o regional vê o total e as planilhas por mês, ano e dia', async () => {
    const user = userEvent.setup()
    signInAs(REGIONAL)
    vi.mocked(fetchLeadsReceived).mockResolvedValue({
      sheets: [
        { id: 's1', title: 'Riva Regional', teamName: 'Pipeline do regional', connected: true },
        { id: 's2', title: 'Leads Laura', teamName: 'Laura', connected: true },
      ],
      days: [
        { date: '2025-03-10', sheetId: 's1', count: 4 },
        { date: '2025-03-11', sheetId: 's2', count: 6 },
        { date: '2025-04-01', sheetId: 's2', count: 5 },
      ],
    })
    renderDashboard('leads-recebidos')

    await user.selectOptions(await screen.findByRole('combobox', { name: 'Ano' }), '2025')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Mês' }), 'Março')
    const total = screen.getByRole('region', { name: 'Total geral' })
    const sheets = screen.getByRole('region', { name: 'Leads por planilha' })
    expect(total).toHaveTextContent('10 leads')
    expect(within(sheets).getByRole('row', { name: /Leads Laura/ })).toHaveTextContent('660,0%')

    await user.click(screen.getByRole('button', { name: 'Ano' }))
    expect(total).toHaveTextContent('15 leads')

    await user.click(within(total).getByRole('button', { name: /^Março\/2025: 10 leads/ }))
    await user.click(within(total).getByRole('button', { name: /^10\/03\/2025: 4 leads/ }))
    expect(total).toHaveTextContent('4 leads')
    expect(screen.getByLabelText('Dia', { selector: 'input' })).toHaveValue('2025-03-10')
    await user.click(screen.getByRole('button', { name: 'Próximo dia' }))
    expect(total).toHaveTextContent('6 leads')
  })

  it.each([MANAGER, BROKER])('$role não vê a aba e volta para a Visão Geral', async (access) => {
    signInAs(access)
    renderDashboard('leads-recebidos')

    await waitFor(() =>
      expect(screen.getByRole('link', { name: /Visão Geral/ })).toHaveAttribute('aria-current', 'page'),
    )
    expect(screen.queryByRole('link', { name: /Leads Recebidos/ })).not.toBeInTheDocument()
  })
})

describe('Performance do Dia', () => {
  const at = (hour: number, day = 10) => `2026-12-${day}T${String(hour).padStart(2, '0')}:00:00-03:00`
  const PERFORMANCE: PerformanceData = {
    queue: [
      queueItem({ id: 'fila-gestor', brokerId: null, dueDate: '2026-12-09' }),
      queueItem({ id: 'fila-arthur', brokerId: 'arthur-amaral', dueDate: '2026-12-10', completedAt: at(9) }),
      queueItem({ id: 'fila-laura', brokerId: 'laura-muniz', dueDate: '2026-12-08' }),
      queueItem({ id: 'fila-vitor', brokerId: 'vitor-oliveira', dueDate: '2026-12-08' }),
    ],
    interactions: [
      { id: 'i1', queueItemId: 'fila-arthur', brokerId: 'arthur-amaral', kind: 'visita', createdAt: at(9) },
      { id: 'i2', queueItemId: 'fila-laura', brokerId: 'laura-muniz', kind: 'lead', createdAt: at(9) },
      { id: 'i3', queueItemId: 'fila-vitor', brokerId: 'vitor-oliveira', kind: 'lead', createdAt: at(9) },
    ],
    sales: [],
    dutySchedule: [{ id: 'escala', date: '2026-12-10', brokerIds: ['laura-muniz'] }],
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-10T13:00:00Z'))
    vi.mocked(fetchPerformanceData).mockResolvedValue(PERFORMANCE)
  })
  afterEach(() => vi.useRealTimers())

  it('gestor começa em "Minha Performance": a fila sem corretor', async () => {
    signInAs(MANAGER)
    renderDashboard('performance-do-dia')

    expect(await kpi('Tarefas Pendentes')).toHaveTextContent('1')
    expect(await kpi('Interações / Contatos')).toHaveTextContent('0')
    expect(screen.getByRole('button', { name: 'Minha Performance' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Laura Muniz', { selector: 'span' })).toBeInTheDocument()
  })

  it('"Toda a Equipe" soma a fila e as interações de todos', async () => {
    signInAs(REGIONAL)
    const user = userEvent.setup()
    renderDashboard('performance-do-dia')
    await kpi('Tarefas Pendentes')

    await user.click(screen.getByRole('button', { name: 'Toda a Equipe' }))

    expect(await kpi('Interações / Contatos')).toHaveTextContent('3')
    expect(await kpi('Tarefas Concluídas')).toHaveTextContent('1')
    expect(await kpi('Tarefas Pendentes')).toHaveTextContent('3')
  })

  it('filtro de equipe restringe "Toda a Equipe" aos corretores da equipe', async () => {
    signInAs(REGIONAL)
    const user = userEvent.setup()
    renderDashboard('performance-do-dia')
    await screen.findByRole('option', { name: 'Equipe Laura' })

    await user.click(screen.getByRole('button', { name: 'Toda a Equipe' }))
    await user.selectOptions(teamSelect(), '9')

    expect(await kpi('Interações / Contatos')).toHaveTextContent('2')
  })

  it('filtro de corretor mostra só o dia dele', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    renderDashboard('performance-do-dia')
    await kpi('Tarefas Pendentes')

    await user.selectOptions(brokerSelect(), 'arthur-amaral')

    expect(await kpi('Visitas Realizadas')).toHaveTextContent('1')
    expect(await kpi('Tarefas Concluídas')).toHaveTextContent('1')
    expect(await kpi('Tarefas Pendentes')).toHaveTextContent('0')
    expect(screen.getByRole('button', { name: 'Minha Performance' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('corretor começa em "Minha Performance" e vê o dia de qualquer colega ou de todas as equipes', async () => {
    signInAs(BROKER)
    const user = userEvent.setup()
    renderDashboard('performance-do-dia')

    expect(await kpi('Tarefas Concluídas')).toHaveTextContent('1')
    expect(screen.getByRole('button', { name: 'Minha Performance' })).toHaveAttribute('aria-pressed', 'true')

    await user.selectOptions(brokerSelect(), 'vitor-oliveira')
    expect(await kpi('Interações / Contatos')).toHaveTextContent('1')
    expect(await kpi('Tarefas Pendentes')).toHaveTextContent('1')

    await user.click(screen.getByRole('button', { name: 'Toda a Equipe' }))
    expect(await kpi('Interações / Contatos')).toHaveTextContent('3')

    await user.click(screen.getByRole('button', { name: 'Minha Performance' }))
    expect(brokerSelect()).toHaveValue('arthur-amaral')
    expect(await kpi('Interações / Contatos')).toHaveTextContent('1')
  })

  it('falha ao carregar mostra o aviso', async () => {
    signInAs(MANAGER)
    vi.mocked(fetchPerformanceData).mockRejectedValue(new Error('offline'))
    renderDashboard('performance-do-dia')

    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
