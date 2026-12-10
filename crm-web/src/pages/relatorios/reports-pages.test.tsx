import { fireEvent, render as renderPage, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiGet } from '@/services/api'
import { fetchReportsData } from '@/services/reports.service'
import { getAccess, getSession, isBrokerUser, seesAllTeams, type SessionAccess } from '@/services/session.service'
import { BROKERS, historyEntry, ORIGINS, queueItem, STAGES } from '@/test/factories'
import type { ReportsData } from '@/types/reports'
import { downloadCsv } from '@/utils/download'
import ClassicReportsPage from './classicos'
import ManagerReportsPage from './gerenciais'

// Só a API, a sessão e o download são simulados: filtros, cálculos e telas rodam de verdade.
vi.mock('@/services/reports.service', () => ({ fetchReportsData: vi.fn() }))
vi.mock('@/services/api', () => ({ apiGet: vi.fn() }))
vi.mock('@/services/session.service', () => ({
  getAccess: vi.fn(),
  getSession: vi.fn(),
  isBrokerUser: vi.fn(),
  seesAllTeams: vi.fn(),
}))
vi.mock('@/utils/download', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/download')>()),
  downloadCsv: vi.fn(),
}))

const MANAGER: SessionAccess = { accountId: '9', role: 'gerente', teamId: '9', brokerId: 'laura-muniz', seesAllTeams: false }
const REGIONAL: SessionAccess = { accountId: '2', role: 'gerente-regional', teamId: null, brokerId: null, seesAllTeams: true }
const BROKER: SessionAccess = { accountId: '1', role: 'corretor', teamId: '9', brokerId: 'arthur-amaral', seesAllTeams: false }

function signInAs(access: SessionAccess) {
  vi.mocked(getAccess).mockReturnValue(access)
  vi.mocked(getSession).mockReturnValue({ name: 'Arthur Amaral', role: access.role } as ReturnType<typeof getSession>)
  vi.mocked(isBrokerUser).mockReturnValue(access.role === 'corretor')
  vi.mocked(seesAllTeams).mockReturnValue(access.seesAllTeams)
}

const at = (date: string, hour = 10) => `${date}T${String(hour).padStart(2, '0')}:00:00-03:00`

/**
 * Hoje é 10/12/2026. Nos últimos 30 dias: A (Arthur, equipe 9, Meta ADS), B (Laura, equipe 9, venda por indicação) e
 * C (Vitor, equipe 15, Meta ADS, parado há 9 dias e redistribuído). D (Arthur, perdido) entrou em outubro.
 */
const DATA: ReportsData = {
  history: [
    historyEntry({ id: 'a', name: 'Lead A', brokerId: 'arthur-amaral', managerId: '9', createdAt: at('2026-12-08') }),
    historyEntry({
      id: 'b',
      name: 'Lead B',
      brokerId: 'laura-muniz',
      managerId: '9',
      originId: 'indicacao',
      stageId: 'venda-concluida',
      createdAt: at('2026-12-09', 9),
      visitedAt: at('2026-12-09', 11),
      closedAt: at('2026-12-09', 15),
    }),
    historyEntry({
      id: 'c',
      name: 'Lead C',
      brokerId: 'vitor-oliveira',
      managerId: '15',
      stageId: 'retorno',
      createdAt: at('2026-12-01'),
      redistributed: true,
    }),
    historyEntry({
      id: 'd',
      name: 'Lead D',
      brokerId: 'arthur-amaral',
      managerId: '9',
      stageId: 'lead-perdido',
      createdAt: at('2026-10-01'),
    }),
  ],
  queue: [
    queueItem({ id: 'q-arthur', brokerId: 'arthur-amaral', dueDate: '2026-12-05' }),
    queueItem({ id: 'q-laura', brokerId: 'laura-muniz', dueDate: '2026-12-10' }),
    queueItem({ id: 'q-vitor', brokerId: 'vitor-oliveira', dueDate: '2026-12-01' }),
  ],
  stages: STAGES,
  brokers: BROKERS,
  origins: ORIGINS,
}

const TEAMS = [
  { id: '9', name: 'Equipe Laura' },
  { id: '15', name: 'Equipe Mikaelly' },
]

/** Card de indicador pelo rótulo. */
async function kpi(label: string): Promise<HTMLElement> {
  const element = await screen.findByText(label, { selector: 'span' })
  const card = element.closest('article')
  if (!card) throw new Error(`Card ${label} não encontrado`)
  return card
}

/** Valor e legenda do card, separados: "3 | 2 ativos em fluxo". */
async function kpiValue(label: string): Promise<string> {
  const [, value, caption] = [...(await kpi(label)).children].map((child) => child.textContent ?? '')
  return `${value} | ${caption}`
}

/** O cabeçalho dos relatórios usa a rota atual (abas Clássicos/Gerenciais). */
function render(page: ReactElement) {
  return renderPage(<MemoryRouter initialEntries={['/relatorios']}>{page}</MemoryRouter>)
}

const brokerSelect = () => screen.getByRole('combobox', { name: 'Corretor' })
const teamSelect = () => screen.getByRole('combobox', { name: 'Equipe' })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T13:00:00Z'))
  vi.mocked(fetchReportsData).mockResolvedValue(DATA)
  vi.mocked(apiGet).mockResolvedValue(TEAMS)
})
afterEach(() => vi.useRealTimers())

describe('Relatórios Clássicos', () => {
  it('abre nos últimos 30 dias com todos os indicadores', async () => {
    signInAs(MANAGER)
    render(<ClassicReportsPage />)

    expect(await kpiValue('Leads no Período')).toMatch(/^3 \| /)
    expect(await kpiValue('Vendas Concluídas')).toMatch(/^1 \| Taxa Geral: 33,3%$/)
    expect(await kpiValue('Visitas Agendadas / Feitas')).toMatch(/^1 \| /)
    expect(await kpiValue('Leads Parados (>5 dias)')).toMatch(/^1 \| Follow-ups vencidos: 2$/)
    expect(screen.getByRole('button', { name: '30 Dias' })).toHaveAttribute('aria-pressed', 'true')
  })

  it.each([
    ['Hoje', '0'],
    ['7 Dias', '2'],
    ['30 Dias', '3'],
  ])('período "%s" conta %s leads', async (period, expected) => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    render(<ClassicReportsPage />)
    await kpi('Leads no Período')

    await user.click(screen.getByRole('button', { name: period }))

    expect(await kpiValue('Leads no Período')).toMatch(new RegExp(`^${expected} \\|`))
  })

  it('período personalizado usa as datas escolhidas', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    render(<ClassicReportsPage />)
    await kpi('Leads no Período')

    await user.click(screen.getByRole('button', { name: 'Personalizado' }))
    fireEvent.change(screen.getByLabelText('Data inicial'), { target: { value: '2026-10-01' } })
    fireEvent.change(screen.getByLabelText('Data final'), { target: { value: '2026-10-31' } })

    expect(await kpiValue('Leads no Período')).toMatch(/^1 \| Período personalizado$/)
  })

  it('filtro de corretor: só os leads e follow-ups dele', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    render(<ClassicReportsPage />)
    await kpi('Leads no Período')

    await user.selectOptions(brokerSelect(), 'laura-muniz')

    expect(await kpiValue('Leads no Período')).toMatch(/^1 \| /)
    expect(await kpiValue('Vendas Concluídas')).toMatch(/^1 \| Taxa Geral: 100%$/)
    expect(await kpiValue('Leads Parados (>5 dias)')).toMatch(/Follow-ups vencidos: 0/)
  })

  it('filtro de equipe: só os leads e a fila da equipe', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    render(<ClassicReportsPage />)
    await screen.findByRole('option', { name: 'Equipe Mikaelly' })

    await user.selectOptions(teamSelect(), '15')

    expect(await kpiValue('Leads no Período')).toMatch(/^1 \| /)
    expect(await kpiValue('Leads Parados (>5 dias)')).toMatch(/^1 \| Follow-ups vencidos: 1$/)
    expect(within(brokerSelect()).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Todos os corretores',
      'Vitor Oliveira',
    ])
  })

  it.each([
    ['meta-ads', '2'],
    ['meta-ads-todas', '2'],
    ['encaminhados', '1'],
    ['indicacao', '1'],
    ['site-forja', '0'],
  ])('filtro de origem "%s" conta %s leads', async (origin, expected) => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    render(<ClassicReportsPage />)
    await kpi('Leads no Período')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Filtrar por Origem do Lead' }), origin)

    expect(await kpiValue('Leads no Período')).toMatch(new RegExp(`^${expected} \\|`))
  })

  it('o corretor começa no próprio relatório e pode ver os colegas e as outras equipes', async () => {
    signInAs(BROKER)
    const user = userEvent.setup()
    render(<ClassicReportsPage />)

    expect(await kpiValue('Leads no Período')).toMatch(/^1 \| /)
    expect(brokerSelect()).toHaveValue('arthur-amaral')

    await user.selectOptions(brokerSelect(), 'vitor-oliveira')
    expect(await kpiValue('Leads no Período')).toMatch(/^1 \| /)
    expect(await kpiValue('Leads Parados (>5 dias)')).toMatch(/^1 \| Follow-ups vencidos: 1$/)

    await user.selectOptions(brokerSelect(), '')
    expect(await kpiValue('Leads no Período')).toMatch(/^3 \| /)

    await screen.findByRole('option', { name: 'Equipe Mikaelly' })
    await user.selectOptions(teamSelect(), '15')
    expect(await kpiValue('Leads no Período')).toMatch(/^1 \| /)
  })

  it('exporta o relatório completo em CSV', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    render(<ClassicReportsPage />)
    await kpi('Leads no Período')

    await user.click(screen.getByRole('button', { name: /Baixar CSV \/ Excel/ }))

    expect(downloadCsv).toHaveBeenCalledWith(
      'relatorio-comercial-classico.csv',
      expect.stringContaining('"Leads no Período";"3"'),
    )
  })

  it('falha ao carregar mostra o aviso e "Tentar novamente" recarrega', async () => {
    signInAs(MANAGER)
    vi.mocked(fetchReportsData).mockRejectedValueOnce(new Error('offline'))
    const user = userEvent.setup()
    render(<ClassicReportsPage />)

    await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }))

    expect(await kpiValue('Leads no Período')).toMatch(/^3 \| /)
    expect(fetchReportsData).toHaveBeenCalledTimes(2)
  })
})

describe('Relatórios Gerenciais', () => {
  it('abre nos últimos 30 dias com volume, conversão, perda e tempo até a venda', async () => {
    signInAs(MANAGER)
    render(<ManagerReportsPage />)

    expect(await kpiValue('Volume no Período')).toMatch(/^3 \| /)
    expect(await kpiValue('Conversão Geral')).toMatch(/^33,3% \| /)
    expect(await kpiValue('Taxa de Perda')).toMatch(/^0% \| /)
    expect(await kpiValue('Tempo Médio até Venda')).toMatch(/^0 dias \| /)
  })

  it.each([
    ['Hoje', '0', '0%'],
    ['7 Dias', '2', '0%'],
    ['Mês Atual', '3', '0%'],
    ['Tudo (Geral)', '4', '25%'],
  ])('período "%s": %s leads e perda de %s', async (period, volume, loss) => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    render(<ManagerReportsPage />)
    await kpi('Volume no Período')

    await user.click(screen.getByRole('button', { name: period }))

    expect(await kpiValue('Volume no Período')).toMatch(new RegExp(`^${volume} \\|`))
    expect(await kpiValue('Taxa de Perda')).toMatch(new RegExp(`^${loss} \\|`))
  })

  it('filtro de equipe e de corretor recalculam os indicadores e a equipe', async () => {
    signInAs(REGIONAL)
    const user = userEvent.setup()
    render(<ManagerReportsPage />)
    await screen.findByRole('option', { name: 'Equipe Laura' })
    expect(screen.getByRole('button', { name: 'Performance da Equipe (3)' })).toBeInTheDocument()

    await user.selectOptions(teamSelect(), '9')
    expect(await kpiValue('Volume no Período')).toMatch(/^2 \| /)
    expect(screen.getByRole('button', { name: 'Performance da Equipe (2)' })).toBeInTheDocument()

    await user.selectOptions(brokerSelect(), 'laura-muniz')
    expect(await kpiValue('Volume no Período')).toMatch(/^1 \| /)
    expect(await kpiValue('Conversão Geral')).toMatch(/^100% \| /)
    expect(screen.getByRole('button', { name: 'Performance da Equipe (1)' })).toBeInTheDocument()
  })

  it('seções: cada aba mostra só o que é dela', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    render(<ManagerReportsPage />)
    await kpi('Volume no Período')

    const gargalo = () => screen.queryByRole('region', { name: 'Gargalo Atual Identificado no Pipeline' })
    expect(gargalo()).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Performance da Equipe/ }))
    expect(gargalo()).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Gargalos & Prazos' }))
    expect(gargalo()).toBeInTheDocument()
  })

  it('"Ver leads" do gargalo abre a lista dos leads da etapa', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    render(<ManagerReportsPage />)
    await kpi('Volume no Período')

    await user.click(screen.getByRole('button', { name: /Ver 1 Leads Desta Etapa/ }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent(/Leads na etapa/)
    await user.click(within(dialog).getByRole('button', { name: 'Fechar lista' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('exporta o relatório gerencial em CSV', async () => {
    signInAs(MANAGER)
    const user = userEvent.setup()
    render(<ManagerReportsPage />)
    await kpi('Volume no Período')

    await user.click(screen.getByRole('button', { name: /Baixar CSV \/ Excel/ }))

    expect(downloadCsv).toHaveBeenCalledWith(
      'relatorio-gerencial.csv',
      expect.stringContaining('"Volume no Período";"3"'),
    )
  })
})
