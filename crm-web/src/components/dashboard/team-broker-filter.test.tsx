import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { apiGet } from '@/services/api'
import { BROKERS } from '@/test/factories'
import { EMPTY_TEAM_FILTER, type TeamBrokerFilterValue } from '@/utils/team-filter'
import TeamBrokerFilter from './team-broker-filter'

vi.mock('@/services/api', () => ({ apiGet: vi.fn() }))

const MANAGERS = [
  { id: '9', name: 'Equipe Laura' },
  { id: '15', name: 'Equipe Mikaelly' },
]

/** O filtro com estado, como nas telas; `onChange` registra cada mudança. */
function Harness({ onChange }: { onChange: (value: TeamBrokerFilterValue) => void }) {
  const [value, setValue] = useState(EMPTY_TEAM_FILTER)
  return (
    <TeamBrokerFilter
      idPrefix="teste"
      value={value}
      brokers={BROKERS}
      onChange={(next) => {
        setValue(next)
        onChange(next)
      }}
    />
  )
}

function brokerOptions(): string[] {
  return within(screen.getByRole('combobox', { name: 'Corretor' })).getAllByRole('option').map((option) => option.textContent ?? '')
}

describe('Filtro de equipe e corretor', () => {
  it('todos os cargos veem as duas listas, com todas as equipes e todos os corretores', async () => {
    vi.mocked(apiGet).mockResolvedValue(MANAGERS)

    render(<Harness onChange={vi.fn()} />)

    await screen.findByRole('option', { name: 'Equipe Mikaelly' })
    expect(apiGet).toHaveBeenCalledWith('/teams')
    expect(within(screen.getByRole('combobox', { name: 'Equipe' })).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Todas as equipes',
      'Equipe Laura',
      'Equipe Mikaelly',
    ])
    expect(brokerOptions()).toEqual(['Todos os corretores', 'Arthur Amaral', 'Laura Muniz', 'Vitor Oliveira'])
  })

  it('falha ao buscar as equipes deixa só "Todas as equipes"', async () => {
    vi.mocked(apiGet).mockRejectedValue(new Error('offline'))

    render(<Harness onChange={vi.fn()} />)

    const team = screen.getByRole('combobox', { name: 'Equipe' })
    await vi.waitFor(() => expect(team).toBeEnabled())
    expect(within(team).getAllByRole('option').map((o) => o.textContent)).toEqual(['Todas as equipes'])
  })

  it('escolher a equipe limita a lista de corretores a ela', async () => {
    vi.mocked(apiGet).mockResolvedValue(MANAGERS)
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)

    await screen.findByRole('option', { name: 'Equipe Mikaelly' })
    await user.selectOptions(screen.getByRole('combobox', { name: 'Equipe' }), '15')

    expect(brokerOptions()).toEqual(['Todos os corretores', 'Vitor Oliveira'])
    expect(onChange).toHaveBeenLastCalledWith({ teamId: '15', brokerId: '' })
  })

  it('trocar para uma equipe que não tem o corretor escolhido limpa o corretor', async () => {
    vi.mocked(apiGet).mockResolvedValue(MANAGERS)
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await screen.findByRole('option', { name: 'Equipe Laura' })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Corretor' }), 'arthur-amaral')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Equipe' }), '9')
    expect(onChange).toHaveBeenLastCalledWith({ teamId: '9', brokerId: 'arthur-amaral' })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Equipe' }), '15')
    expect(onChange).toHaveBeenLastCalledWith({ teamId: '15', brokerId: '' })
  })
})
