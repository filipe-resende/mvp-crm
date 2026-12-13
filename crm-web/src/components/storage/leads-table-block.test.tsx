import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Lead } from '@/types/pipeline'
import type { StorageLookups } from '@/utils/lead-storage'
import LeadsTableBlock from './leads-table-block'

const LOOKUPS: StorageLookups = {
  stageNames: new Map([['encaminhar', 'Encaminhar']]),
  originNames: new Map([['meta-ads', 'Meta ADS']]),
  typologyNames: new Map(),
  brokerNames: new Map(),
  incomeRangeLabels: new Map(),
}

function lead(n: number): Lead {
  return {
    id: `lead-${n}`,
    stageId: 'encaminhar',
    name: `Lead ${n}`,
    temperature: 'quente',
    awareness: 'NC1',
    typologyId: null,
    primaryPhone: `(31) 97777-${String(n).padStart(4, '0')}`,
    secondaryPhone: null,
    incomeRangeId: null,
    originId: 'meta-ads',
    sourcePageId: null,
    referredBy: null,
    brokerId: null,
    createdAt: '2026-12-11T19:00:00-03:00',
    sourceSheetId: 'planilha-1',
  }
}

describe('Bloco de leads do Armazenamento', () => {
  it('mostra o cabeçalho, quantos leads o bloco tem e abre o lead ao clicar na linha', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    render(
      <LeadsTableBlock
        label="Leads da planilha Leads Meta"
        header={<h2>Leads Meta</h2>}
        leads={[lead(1), lead(2)]}
        lookups={LOOKUPS}
        isBrokerView={false}
        emptyText="Nada aqui."
        onSelect={onSelect}
      />,
    )

    const block = screen.getByRole('region', { name: 'Leads da planilha Leads Meta' })
    expect(within(block).getByRole('heading', { name: 'Leads Meta' })).toBeInTheDocument()
    expect(within(block).getByText('2 leads')).toBeInTheDocument()

    await user.click(within(block).getByText('Lead 2'))
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'lead-2' }))
  })

  it('sem leads mostra o texto do bloco e não tem "Ver mais"', () => {
    render(
      <LeadsTableBlock label="Vazio" leads={[]} lookups={LOOKUPS} isBrokerView={false} emptyText="Nenhum lead importado desta planilha ainda." onSelect={vi.fn()} />,
    )

    expect(screen.getByText('Nenhum lead importado desta planilha ainda.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ver mais leads/ })).not.toBeInTheDocument()
  })

  it('mostra 5 leads e "Ver mais" traz os próximos 5', async () => {
    const user = userEvent.setup()
    const leads = Array.from({ length: 12 }, (_, i) => lead(i + 1))
    render(<LeadsTableBlock label="Grande" leads={leads} lookups={LOOKUPS} isBrokerView={false} emptyText="" onSelect={vi.fn()} />)

    expect(screen.getByText('Mostrando 5 de 12.')).toBeInTheDocument()
    expect(screen.getByText('Lead 5')).toBeInTheDocument()
    expect(screen.queryByText('Lead 6')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Ver mais leads \(5 de 7 restantes\)/ }))
    expect(screen.getByText('Lead 10')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Ver mais leads \(2 de 2 restantes\)/ }))
    expect(screen.getByText('Lead 12')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ver mais leads/ })).not.toBeInTheDocument()
  })

  it('o botão de excluir na coluna Ações chama onDelete sem abrir o lead', async () => {
    const onSelect = vi.fn()
    const onDelete = vi.fn()
    const user = userEvent.setup()
    render(
      <LeadsTableBlock label="Bloco" leads={[lead(1)]} lookups={LOOKUPS} isBrokerView={false} emptyText="" onSelect={onSelect} onDelete={onDelete} />,
    )

    await user.click(screen.getByRole('button', { name: 'Excluir Lead 1' }))
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'lead-1' }))
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('sem onDelete não mostra o botão de excluir', () => {
    render(<LeadsTableBlock label="Bloco" leads={[lead(1)]} lookups={LOOKUPS} isBrokerView={false} emptyText="" onSelect={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Excluir Lead 1' })).not.toBeInTheDocument()
  })
})
