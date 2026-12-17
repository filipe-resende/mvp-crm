import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchLeadBrokerHistory } from '@/services/lead.service'
import { getAccess, type SessionAccess } from '@/services/session.service'
import type { Lead } from '@/types/pipeline'
import type { StorageLookups } from '@/utils/lead-storage'
import LeadDetailsDialog from './lead-details-dialog'

vi.mock('@/services/lead.service', () => ({ fetchLeadBrokerHistory: vi.fn() }))
vi.mock('@/services/session.service', () => ({ getAccess: vi.fn() }))

const LEAD = {
  id: 'lead-1',
  stageId: 'encaminhar',
  name: 'Ana Silva',
  temperature: 'quente',
  awareness: 'NC1',
  typologyId: null,
  primaryPhone: '(31) 97777-0001',
  secondaryPhone: null,
  incomeRangeId: null,
  originId: 'meta-ads',
  sourcePageId: null,
  referredBy: null,
  brokerId: null,
  createdAt: '2026-12-11T19:00:00-03:00',
  notes: 'Prefere contato à tarde.',
} as Lead

const LOOKUPS: StorageLookups = {
  stageNames: new Map(),
  originNames: new Map(),
  typologyNames: new Map(),
  brokerNames: new Map(),
  incomeRangeLabels: new Map(),
}

function renderAs(role: string) {
  vi.mocked(getAccess).mockReturnValue({ role } as SessionAccess)
  render(
    <MemoryRouter>
      <LeadDetailsDialog lead={LEAD} lookups={LOOKUPS} onClose={() => {}} />
    </MemoryRouter>,
  )
}

describe('Lead Completo: passagem pelos corretores', () => {
  beforeEach(() => {
    vi.mocked(fetchLeadBrokerHistory).mockReset().mockResolvedValue([])
  })

  it.each(['gerente', 'gerente-regional'])('%s vê o histórico, abaixo das observações', async (role) => {
    renderAs(role)

    const heading = await screen.findByRole('heading', { name: 'Passagem pelos corretores' })
    const notes = screen.getByText('Prefere contato à tarde.')
    expect(notes.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it.each(['corretor', 'diretor', 'superadmin'])('%s não vê o histórico', (role) => {
    renderAs(role)

    expect(screen.queryByRole('heading', { name: 'Passagem pelos corretores' })).not.toBeInTheDocument()
    expect(fetchLeadBrokerHistory).not.toHaveBeenCalled()
  })
})
