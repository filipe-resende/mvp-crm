import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { TeamSheetSummary } from '@/types/settings'
import SheetTitle from './sheet-title'

const LAURA: TeamSheetSummary = {
  managerId: '9',
  teamName: 'Laura Sousa',
  sheetId: '1abcDEF_ghij-klmnopqrstuv',
  sheetTitle: 'Leads Meta — MVP',
  lastSyncAt: '2026-12-11T21:26:02-03:00',
}

describe('Título da planilha no Armazenamento', () => {
  it('mostra o nome da planilha da equipe com o link para o Google Sheets', () => {
    render(<SheetTitle sheets={[LAURA]} showTeam={false} />)

    expect(screen.getByRole('heading', { name: /Planilha:\s*Leads Meta — MVP/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Leads Meta — MVP/ })).toHaveAttribute(
      'href',
      'https://docs.google.com/spreadsheets/d/1abcDEF_ghij-klmnopqrstuv/edit',
    )
  })

  it('quem vê todas as equipes vê uma planilha por equipe', () => {
    const mikaelly = { ...LAURA, managerId: '15', teamName: 'Mikaelly Castro', sheetTitle: 'Leads Equipe 2' }
    render(<SheetTitle sheets={[LAURA, mikaelly]} showTeam />)

    expect(screen.getByRole('heading', { name: /Planilha da equipe Laura Sousa:\s*Leads Meta — MVP/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Planilha da equipe Mikaelly Castro:\s*Leads Equipe 2/ })).toBeInTheDocument()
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
