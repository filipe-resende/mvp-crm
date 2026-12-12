import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { TeamSheetSummary } from '@/types/settings'
import SheetTitle from './sheet-title'

const LAURA: TeamSheetSummary = {
  managerId: '9',
  teamName: 'Laura Sousa',
  sheetId: '1abcDEF_ghij-klmnopqrstuv',
  sheetTitle: 'Leads Meta — MVP',
  lastSyncAt: '2026-12-11T21:26:02-03:00',
  addedBy: 'link',
  leadCount: 12,
}

const SHARED: TeamSheetSummary = {
  ...LAURA,
  sheetId: '2zzzSHARED_sheet-0000000000',
  sheetTitle: 'Leads Novembro',
  addedBy: 'compartilhamento',
  leadCount: 1,
}

describe('Planilhas no Armazenamento', () => {
  it('mostra o nome da planilha, quantos leads vieram dela e o link para o Google Sheets', () => {
    render(<SheetTitle sheets={[LAURA]} showTeam={false} />)

    const item = screen.getByRole('listitem')
    expect(item).toHaveTextContent(/Planilha:\s*Leads Meta — MVP/)
    expect(item).toHaveTextContent('12 leads')
    expect(screen.getByRole('link', { name: /Leads Meta — MVP/ })).toHaveAttribute(
      'href',
      'https://docs.google.com/spreadsheets/d/1abcDEF_ghij-klmnopqrstuv/edit',
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument() // sem onRemove, sem X
  })

  it('uma equipe com várias planilhas mostra todas; quem vê todas as equipes vê o nome da equipe', () => {
    const mikaelly = { ...LAURA, managerId: '15', teamName: 'Mikaelly Castro', sheetId: 'outra', sheetTitle: 'Leads Equipe 2' }
    render(<SheetTitle sheets={[LAURA, SHARED, mikaelly]} showTeam />)

    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent(/Planilha da equipe Laura Sousa:\s*Leads Meta — MVP/)
    expect(items[1]).toHaveTextContent(/Planilha da equipe Laura Sousa:\s*Leads Novembro/)
    expect(items[1]).toHaveTextContent('1 lead')
    expect(items[2]).toHaveTextContent(/Planilha da equipe Mikaelly Castro:\s*Leads Equipe 2/)
  })

  it('o X de cada planilha pede a remoção dela', async () => {
    const onRemove = vi.fn()
    const user = userEvent.setup()
    render(<SheetTitle sheets={[LAURA, SHARED]} showTeam={false} onRemove={onRemove} />)

    await user.click(screen.getByRole('button', { name: 'Remover a planilha Leads Novembro e apagar os leads dela' }))

    expect(onRemove).toHaveBeenCalledWith(SHARED)
  })

  it('enquanto uma planilha é removida, os X ficam desabilitados', () => {
    render(<SheetTitle sheets={[LAURA, SHARED]} showTeam={false} onRemove={vi.fn()} removingId={SHARED.sheetId} />)

    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled()
  })

  it('antes da primeira sincronização avisa que o nome ainda vai aparecer', () => {
    render(<SheetTitle sheets={[{ ...LAURA, sheetTitle: null, lastSyncAt: null }]} showTeam={false} />)

    expect(screen.getByText('Planilha configurada')).toBeInTheDocument()
    expect(screen.getByText('(o nome aparece após a próxima sincronização)')).toBeInTheDocument()
  })

  it('sem planilha configurada informa; enquanto carrega não mostra nada', () => {
    const { container, rerender } = render(<SheetTitle sheets={null} showTeam={false} />)
    expect(container).toBeEmptyDOMElement()

    rerender(<SheetTitle sheets={[]} showTeam={false} />)
    expect(screen.getByText('Nenhuma planilha do Meta Ads configurada.')).toBeInTheDocument()
  })
})
