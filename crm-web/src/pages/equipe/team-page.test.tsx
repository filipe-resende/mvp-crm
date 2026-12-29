import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAccess, getSession, seesAllTeams } from '@/services/session.service'
import { fetchTeamData } from '@/services/team.service'
import type { AccountRole, UserAccount } from '@/types/settings'
import TeamPage from './index'

vi.mock('@/services/session.service', () => ({ getAccess: vi.fn(), getSession: vi.fn(), seesAllTeams: vi.fn() }))
vi.mock('@/services/team.service', () => ({
  fetchTeamData: vi.fn(),
  createInviteCode: vi.fn(),
  deleteAccount: vi.fn(),
  revokeInviteCode: vi.fn(),
}))

function account(id: string, name: string, role: AccountRole, managerId: string | null = null): UserAccount {
  return { id, name, role, managerId, email: `${id}@teste.dev`, status: 'ativo' } as UserAccount
}

beforeEach(() => {
  vi.mocked(getSession).mockReturnValue(null)
  vi.mocked(getAccess).mockReturnValue(null)
  vi.mocked(fetchTeamData).mockResolvedValue({
    accounts: [
      account('g1', 'Gerente Laura', 'gerente'),
      account('g2', 'Gerente Mikaely', 'gerente'),
      account('c1', 'Corretor Arthur', 'corretor', 'g1'),
      account('c2', 'Corretor Daniel', 'corretor', 'g2'),
      account('c3', 'Corretor Avulso', 'corretor'),
    ],
    inviteCodes: [],
    statsByBroker: new Map(),
  })
})

function renderPage() {
  render(<MemoryRouter><TeamPage /></MemoryRouter>)
}

describe('filtro por gerente', () => {
  it('mostra o gerente escolhido e os corretores dele, junto com a busca', async () => {
    const user = userEvent.setup()
    vi.mocked(seesAllTeams).mockReturnValue(true)
    renderPage()
    const filter = await screen.findByRole('combobox', { name: 'Filtrar por gerente' })
    const list = within(screen.getByRole('region', { name: 'Lista de membros da equipe' }))
    expect(list.getByText('Corretor Arthur')).toBeInTheDocument()

    await user.selectOptions(filter, 'Gerente Mikaely')
    expect(list.getByText('Corretor Daniel')).toBeInTheDocument()
    expect(list.getByText('Gerente Mikaely')).toBeInTheDocument()
    expect(list.queryByText('Corretor Arthur')).not.toBeInTheDocument()

    await user.type(screen.getByRole('searchbox'), 'arthur')
    expect(list.getByText('Nenhum membro encontrado para os filtros.')).toBeInTheDocument()
    await user.clear(screen.getByRole('searchbox'))

    await user.selectOptions(filter, 'Corretores sem gerente')
    expect(list.getByText('Corretor Avulso')).toBeInTheDocument()
    expect(list.queryByText('Corretor Daniel')).not.toBeInTheDocument()
  })

  it('não aparece para quem só vê a própria equipe', async () => {
    vi.mocked(seesAllTeams).mockReturnValue(false)
    renderPage()
    expect(await screen.findByText('Corretor Arthur')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Filtrar por gerente' })).not.toBeInTheDocument()
  })
})
