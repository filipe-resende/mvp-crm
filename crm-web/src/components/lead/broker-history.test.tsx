import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchLeadBrokerHistory, type LeadBrokerPassage } from '@/services/lead.service'
import LeadBrokerHistory from './broker-history'

vi.mock('@/services/lead.service', () => ({ fetchLeadBrokerHistory: vi.fn() }))

const STAGES = new Map([
  ['tentativa-contato', 'Tentativa de Contato'],
  ['visita-agendada', 'Visita Agendada'],
])

const at = (hour: number) => `2026-12-13T${String(hour).padStart(2, '0')}:00:00-03:00`

const HISTORY: LeadBrokerPassage[] = [
  { brokerId: 'ana', brokerName: 'Ana Lima', kind: 'oferta', startedAt: at(9), endedAt: at(9), outcome: 'nao-aceitou', steps: [], startedBy: null, endedBy: 'Ana Lima' },
  { brokerId: 'bia', brokerName: 'Bia Souza', kind: 'oferta', startedAt: at(10), endedAt: at(10), outcome: 'aceitou', steps: [], startedBy: null, endedBy: 'Bia Souza' },
  {
    brokerId: 'bia',
    brokerName: 'Bia Souza',
    kind: 'atendimento',
    startedAt: at(10),
    endedAt: at(15),
    outcome: 'voltou-fila',
    steps: [
      { stageId: 'tentativa-contato', at: at(10), by: 'Bia Souza' },
      { stageId: 'visita-agendada', at: at(11), by: 'Bia Souza' },
    ],
    startedBy: 'Bia Souza',
    endedBy: null,
  },
  { brokerId: 'caio', brokerName: 'Caio Reis', kind: 'oferta', startedAt: at(16), endedAt: null, outcome: 'aguardando', steps: [], startedBy: 'Laura Muniz', endedBy: null },
]

describe('Passagem pelos corretores', () => {
  beforeEach(() => {
    vi.mocked(fetchLeadBrokerHistory).mockReset()
  })

  it('mostra cada passagem, o resultado e as etapas com o corretor', async () => {
    vi.mocked(fetchLeadBrokerHistory).mockResolvedValue(HISTORY)
    render(<LeadBrokerHistory leadId="lead-1" stageNames={STAGES} />)

    const items = await screen.findAllByRole('listitem')
    const passages = items.filter((item) => item.parentElement?.tagName === 'OL')
    expect(passages).toHaveLength(4)
    expect(passages[0]).toHaveTextContent('Não aceitou (recusou ou deixou vencer)')
    expect(passages[1]).toHaveTextContent('Aceitou')
    expect(passages[2]).toHaveTextContent('Voltou para a fila')
    expect(within(passages[2]).getByRole('list', { name: 'Etapas com este corretor' })).toHaveTextContent('Visita Agendada')
    expect(passages[3]).toHaveTextContent('Oferta aberta agora')
    // Quem fez cada alteração (sem usuário = Sistema).
    expect(passages[0]).toHaveTextContent('Ofertado por Sistema; encerrado por Ana Lima')
    expect(passages[2]).toHaveTextContent('Entregue por Bia Souza; encerrado por Sistema')
    expect(passages[2]).toHaveTextContent('Visita Agendada em')
    expect(passages[2]).toHaveTextContent('por Bia Souza')
    expect(passages[3]).toHaveTextContent('Ofertado por Laura Muniz')
    expect(passages[3]).not.toHaveTextContent('encerrado por')
    expect(screen.getByText('3 corretores, voltou para a fila 1 vez')).toBeInTheDocument()
    expect(fetchLeadBrokerHistory).toHaveBeenCalledWith('lead-1')
  })

  it('sem passagens', async () => {
    vi.mocked(fetchLeadBrokerHistory).mockResolvedValue([])
    render(<LeadBrokerHistory leadId="lead-1" stageNames={STAGES} />)

    expect(await screen.findByText('Ainda não passou por nenhum corretor.')).toBeInTheDocument()
  })

  it('falha ao carregar permite tentar de novo', async () => {
    vi.mocked(fetchLeadBrokerHistory).mockRejectedValueOnce(new Error('offline')).mockResolvedValue([])
    const user = userEvent.setup()
    render(<LeadBrokerHistory leadId="lead-1" stageNames={STAGES} />)

    await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }))

    expect(await screen.findByText('Ainda não passou por nenhum corretor.')).toBeInTheDocument()
  })
})
