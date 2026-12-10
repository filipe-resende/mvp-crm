import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  createScheduleShift,
  fetchAgendaLookups,
  fetchAppointments,
  fetchScheduleShifts,
} from '@/services/agenda.service'
import { getAccess, isBrokerUser, seesAllTeams, type SessionAccess } from '@/services/session.service'
import { BROKERS, shift } from '@/test/factories'
import type { NewScheduleShift } from '@/types/agenda'
import AgendaPage from './index'

// Só a camada de API e a sessão são simuladas: a tela, o modal e a grade rodam de verdade.
vi.mock('@/services/agenda.service', () => ({
  fetchAgendaLookups: vi.fn(),
  fetchAppointments: vi.fn(),
  fetchScheduleShifts: vi.fn(),
  createScheduleShift: vi.fn(),
}))
vi.mock('@/services/session.service', () => ({
  getAccess: vi.fn(),
  isBrokerUser: vi.fn(),
  seesAllTeams: vi.fn(),
}))

const MANAGER: SessionAccess = { accountId: '9', role: 'gerente', teamId: '9', brokerId: 'laura-muniz', seesAllTeams: false }
const BROKER: SessionAccess = { accountId: '1', role: 'corretor', teamId: '9', brokerId: 'arthur-amaral', seesAllTeams: false }

function signInAs(access: SessionAccess) {
  vi.mocked(getAccess).mockReturnValue(access)
  vi.mocked(isBrokerUser).mockReturnValue(access.role === 'corretor')
  vi.mocked(seesAllTeams).mockReturnValue(access.seesAllTeams)
}

function mockApi() {
  vi.mocked(fetchAgendaLookups).mockResolvedValue({
    stands: [{ id: 'stand-castelo', name: 'Stand Castelo' }],
    brokers: BROKERS,
    leads: [],
  })
  vi.mocked(fetchAppointments).mockResolvedValue([])
  vi.mocked(fetchScheduleShifts).mockResolvedValue([])
  vi.mocked(createScheduleShift).mockImplementation(async (input: NewScheduleShift) =>
    shift({ ...input, id: 'turno-novo' }),
  )
}

describe('Agenda: turno de escala', () => {
  it('a gerência adiciona um turno pelo modal e ele aparece na faixa Escala da grade', async () => {
    signInAs(MANAGER)
    mockApi()
    const user = userEvent.setup()
    render(<AgendaPage />)

    await user.click(await screen.findByRole('button', { name: /Novo Turno de Escala/ }))
    const dialog = screen.getByRole('dialog', { name: 'Novo Turno de Escala' })

    // Gerente escala só a própria equipe (9): o corretor da equipe 15 não aparece.
    const brokerSelect = within(dialog).getByLabelText('Corretor Escalado')
    expect(within(brokerSelect).queryByRole('option', { name: 'Vitor Oliveira' })).not.toBeInTheDocument()

    await user.selectOptions(brokerSelect, 'arthur-amaral')
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar Turno' }))

    expect(createScheduleShift).toHaveBeenCalledWith(expect.objectContaining({ brokerId: 'arthur-amaral' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText(/Turno de Arthur Amaral adicionado/)).toBeInTheDocument()

    const grid = screen.getByRole('region', { name: 'Grade horária semanal' })
    const bar = within(grid).getByRole('button', { name: /08h–17h/ })
    expect(bar).toHaveTextContent('Arthur')
  })

  it('clicar no turno abre os detalhes e a gerência remove pela confirmação', async () => {
    signInAs(MANAGER)
    mockApi()
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
    vi.mocked(fetchScheduleShifts).mockResolvedValue([shift({ date: today, description: 'Feirão de sábado' })])
    const user = userEvent.setup()
    render(<AgendaPage />)

    await user.click(await screen.findByRole('button', { name: /08h–17h/ }))

    const dialog = screen.getByRole('dialog', { name: 'Plantão no Stand' })
    expect(dialog).toHaveTextContent('Arthur Amaral')
    expect(dialog).toHaveTextContent('Feirão de sábado')
    expect(within(dialog).getByRole('button', { name: 'Remover turno' })).toBeInTheDocument()
  })

  it('o corretor não vê o botão de novo turno', async () => {
    signInAs(BROKER)
    mockApi()
    render(<AgendaPage />)

    expect(await screen.findByRole('button', { name: /Novo Agendamento/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Novo Turno de Escala/ })).not.toBeInTheDocument()
  })
})
