import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { seesAllTeams } from '@/services/session.service'
import { discardReceivedSheet, fetchReceivedSheets, linkReceivedSheet } from '@/services/settings.service'
import type { ReceivedSheet, ReceivedSheets, UserAccount } from '@/types/settings'
import ReceivedSheetsCard from './received-sheets-card'

vi.mock('@/services/session.service', () => ({ seesAllTeams: vi.fn() }))
vi.mock('@/services/settings.service', () => ({
  fetchReceivedSheets: vi.fn(),
  linkReceivedSheet: vi.fn(),
  discardReceivedSheet: vi.fn(),
}))

function account(id: string, name: string, role: UserAccount['role'] = 'gerente'): UserAccount {
  return {
    id,
    name,
    email: null,
    role,
    status: 'ativo',
    phone: null,
    creci: null,
    createdAt: '2026-12-01T10:00:00-03:00',
    brokerId: null,
    userId: null,
    passwordResetRequestedAt: null,
  }
}

const ACCOUNTS = [account('9', 'Laura Sousa'), account('15', 'Mikaelly Castro'), account('40', 'Pedro Corretor', 'corretor')]

const PENDING: ReceivedSheet = {
  id: 'arquivo-1',
  title: 'Leads Equipe Nova',
  sharedByEmail: 'alguem@gmail.com',
  sharedByName: 'Alguém',
  receivedAt: '2026-12-11T18:00:00-03:00',
  status: 'pendente',
  managerId: null,
  teamName: null,
  note: 'alguem@gmail.com não é o e-mail de login de um gerente no CRM: escolha a equipe.',
  automatic: false,
  resolvedAt: null,
}

function list(overrides: Partial<ReceivedSheets> = {}): ReceivedSheets {
  return {
    pending: [PENDING],
    recentlyLinked: [],
    checkedAt: '2026-12-11T18:01:00-03:00',
    checkMessage: null,
    serviceAccountEmail: 'robo@projeto.iam.gserviceaccount.com',
    ...overrides,
  }
}

describe('Planilhas recebidas por compartilhamento', () => {
  beforeEach(() => {
    vi.mocked(seesAllTeams).mockReturnValue(true)
    vi.mocked(fetchReceivedSheets).mockResolvedValue(list())
  })

  it('mostra o e-mail da service account e a planilha esperando a equipe, com quem compartilhou', async () => {
    render(<ReceivedSheetsCard accounts={ACCOUNTS} />)

    expect(await screen.findByRole('link', { name: /Leads Equipe Nova/ })).toHaveAttribute(
      'href',
      'https://docs.google.com/spreadsheets/d/arquivo-1/edit',
    )
    expect(screen.getByText('robo@projeto.iam.gserviceaccount.com')).toBeInTheDocument()
    expect(screen.getByText(/Compartilhada por Alguém \(alguem@gmail.com\)/)).toBeInTheDocument()
    // Só gerentes ativos são equipes
    const options = screen.getAllByRole('option').map((option) => option.textContent)
    expect(options).toEqual(['Escolha a equipe', 'Laura Sousa', 'Mikaelly Castro'])
  })

  it('o regional escolhe a equipe e usa a planilha', async () => {
    const onLinked = vi.fn()
    vi.mocked(linkReceivedSheet).mockResolvedValue({ ...PENDING, status: 'ligada', managerId: '15', teamName: 'Mikaelly Castro' })
    const user = userEvent.setup()
    render(<ReceivedSheetsCard accounts={ACCOUNTS} onLinked={onLinked} />)

    await user.click(await screen.findByRole('button', { name: 'Usar na equipe' }))
    expect(screen.getByText('Escolha a equipe para "Leads Equipe Nova".')).toBeInTheDocument()
    expect(linkReceivedSheet).not.toHaveBeenCalled()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Equipe para Leads Equipe Nova' }), '15')
    await user.click(screen.getByRole('button', { name: 'Usar na equipe' }))

    expect(linkReceivedSheet).toHaveBeenCalledWith('arquivo-1', '15')
    expect(
      await screen.findByText('"Leads Equipe Nova" agora é a planilha da equipe de Mikaelly Castro. A importação começa em instantes.'),
    ).toBeInTheDocument()
    expect(onLinked).toHaveBeenCalled()
  })

  it('o gerente usa na própria equipe sem escolher e pode descartar', async () => {
    vi.mocked(seesAllTeams).mockReturnValue(false)
    vi.mocked(linkReceivedSheet).mockResolvedValue({ ...PENDING, status: 'ligada', managerId: '9', teamName: 'Laura Sousa' })
    vi.mocked(discardReceivedSheet).mockResolvedValue({ ...PENDING, status: 'descartada' })
    const user = userEvent.setup()
    render(<ReceivedSheetsCard accounts={ACCOUNTS} />)

    await user.click(await screen.findByRole('button', { name: 'Usar na minha equipe' }))
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(linkReceivedSheet).toHaveBeenCalledWith('arquivo-1', undefined)

    await user.click(screen.getByRole('button', { name: 'Descartar' }))
    await waitFor(() => expect(discardReceivedSheet).toHaveBeenCalledWith('arquivo-1'))
  })

  it('avisa quando a Drive API está desligada e lista as ligadas sozinhas', async () => {
    vi.mocked(fetchReceivedSheets).mockResolvedValue(
      list({
        pending: [],
        checkMessage: 'O Google recusou a busca de planilhas compartilhadas (403): ative a Google Drive API.',
        recentlyLinked: [
          { ...PENDING, id: 'arquivo-2', title: 'Leads Laura', status: 'ligada', managerId: '9', teamName: 'Laura Sousa', automatic: true, resolvedAt: '2026-12-11T18:02:00-03:00' },
        ],
      }),
    )
    render(<ReceivedSheetsCard accounts={ACCOUNTS} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('ative a Google Drive API')
    expect(screen.getByText('Nenhuma planilha esperando a equipe.')).toBeInTheDocument()
    expect(screen.getByText(/equipe Laura Sousa \(ligada sozinha\)/)).toBeInTheDocument()
  })
})
