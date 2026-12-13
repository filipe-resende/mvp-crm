import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Broker, Lead } from '@/types/pipeline'
import ForwardLeadsDialog from './forward-leads-dialog'

const BROKERS: Broker[] = [{ id: 'arthur-amaral', name: 'Arthur Amaral', shortName: 'Arthur', managerId: '9' }]
function lead(overrides: Partial<Lead>): Lead {
  return {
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
    ...overrides,
  }
}

const TEAMS = [
  { id: '15', name: 'Mikaelly Castro' },
  { id: '9', name: 'Laura Sousa' },
]

describe('Encaminhar leads', () => {
  it('quem vê todas as equipes manda o lead de Encaminhar para a equipe de um gerente', async () => {
    const onConfirm = vi.fn().mockResolvedValue(true)
    const user = userEvent.setup()
    render(
      <ForwardLeadsDialog
        leads={[lead({ stageId: 'encaminhar', managerId: null, brokerId: null })]}
        brokers={BROKERS}
        teams={TEAMS}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    )

    const select = screen.getByRole('combobox')
    expect(within(select).getByRole('group', { name: 'Equipe (o gerente distribui)' })).toBeInTheDocument()
    expect(within(select).getByRole('group', { name: 'Corretor' })).toBeInTheDocument()

    await user.selectOptions(select, 'Equipe de Mikaelly Castro')
    await user.click(screen.getByRole('button', { name: 'Encaminhar o lead' }))

    expect(onConfirm).toHaveBeenCalledWith({ kind: 'team', id: '15' }, '')
  })

  it('fora de Encaminhar só lista corretores', async () => {
    const onConfirm = vi.fn().mockResolvedValue(true)
    const user = userEvent.setup()
    render(
      <ForwardLeadsDialog
        leads={[lead({ stageId: 'primeiro-contato', brokerId: null })]}
        brokers={BROKERS}
        teams={TEAMS}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    )

    expect(screen.queryByRole('group')).not.toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox'), 'Arthur Amaral')
    await user.click(screen.getByRole('button', { name: 'Encaminhar o lead' }))

    expect(onConfirm).toHaveBeenCalledWith({ kind: 'broker', id: 'arthur-amaral' }, '')
  })
})
