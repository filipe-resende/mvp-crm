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

describe('Cabeçalho do bloco da planilha no Armazenamento', () => {
  it('mostra o nome da planilha com o link para o Google Sheets', () => {
    render(<SheetTitle sheet={LAURA} showTeam={false} />)

    expect(screen.getByRole('heading', { name: /Leads Meta — MVP/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Leads Meta — MVP/ })).toHaveAttribute(
      'href',
      'https://docs.google.com/spreadsheets/d/1abcDEF_ghij-klmnopqrstuv/edit',
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument() // sem onRemove, sem botão
  })

  it('quem vê todas as equipes vê de que equipe é a planilha', () => {
    render(<SheetTitle sheet={LAURA} showTeam />)

    expect(screen.getByText(/Equipe Laura Sousa/)).toBeInTheDocument()
  })

  it('a planilha do regional aparece como de todas as equipes', () => {
    render(<SheetTitle sheet={{ ...LAURA, managerId: null, teamName: 'Regional (todas as equipes)' }} showTeam />)

    expect(screen.getByText(/^Regional \(todas as equipes\)/)).toBeInTheDocument()
    expect(screen.queryByText(/Equipe Regional/)).not.toBeInTheDocument()
  })

  it('o botão Excluir leads pede a remoção da planilha', async () => {
    const onRemove = vi.fn()
    const user = userEvent.setup()
    render(<SheetTitle sheet={LAURA} showTeam={false} onRemove={onRemove} />)

    await user.click(screen.getByRole('button', { name: 'Excluir leads' }))

    expect(onRemove).toHaveBeenCalledWith(LAURA)
  })

  it('enquanto uma planilha é removida, o botão fica desabilitado', () => {
    const { rerender } = render(<SheetTitle sheet={LAURA} showTeam={false} onRemove={vi.fn()} removingId={LAURA.sheetId} />)
    expect(screen.getByRole('button', { name: 'Excluindo...' })).toBeDisabled()

    rerender(<SheetTitle sheet={LAURA} showTeam={false} onRemove={vi.fn()} removingId="outra" />)
    expect(screen.getByRole('button', { name: 'Excluir leads' })).toBeDisabled()
  })

  it('antes da primeira sincronização avisa que o nome ainda vai aparecer', () => {
    render(<SheetTitle sheet={{ ...LAURA, sheetTitle: null, lastSyncAt: null }} showTeam={false} />)

    expect(screen.getByText('Planilha configurada')).toBeInTheDocument()
    expect(screen.getByText('(o nome aparece após a próxima sincronização)')).toBeInTheDocument()
  })
})
