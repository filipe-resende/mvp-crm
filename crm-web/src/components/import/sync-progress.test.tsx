import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { LeadImport } from '@/types/lead-import'
import SyncProgress from './sync-progress'

function request(overrides: Partial<LeadImport>): LeadImport {
  return {
    id: 'imp-1',
    source: 'meta-ads',
    status: 'pendente',
    fileName: null,
    fileSize: null,
    content: null,
    requestedBy: 'Laura',
    requestedAt: '2026-12-11T21:00:00-03:00',
    summary: null,
    log: [],
    ...overrides,
  }
}

describe('Andamento da sincronização da planilha', () => {
  it('mostra a etapa em andamento e o carregamento enquanto o servidor lê a planilha', () => {
    render(<SyncProgress request={request({ status: 'processando' })} isLive watch="acompanhando" />)

    expect(screen.getByText('Lendo a planilha e criando os leads')).toBeInTheDocument()
    expect(screen.getByRole('log')).toHaveTextContent('Lendo a planilha no Google...')
  })

  it('mostra o registro do servidor no console, com o nível de cada linha, e o resumo', () => {
    render(
      <SyncProgress
        request={request({
          status: 'concluido',
          summary: { created: 1, duplicated: 1, invalid: 1 },
          log: [
            { level: 'info', text: 'Aba "Resumo" pulada: a primeira linha não tem as colunas de nome e telefone/e-mail.' },
            { level: 'aviso', text: 'Aba "Leads": colunas não encontradas: campaign_name.' },
            { level: 'aviso', text: 'Aba "Leads", linha 3: sem nome.' },
          ],
        })}
        isLive
        watch="acompanhando"
      />,
    )

    const console = screen.getByRole('log')
    expect(console).toHaveTextContent('[INFO]Aba "Resumo" pulada')
    expect(console).toHaveTextContent('[AVISO]Aba "Leads": colunas não encontradas: campaign_name.')
    expect(console).toHaveTextContent('[AVISO]Aba "Leads", linha 3: sem nome.')
    expect(console).not.toHaveTextContent('Lendo a planilha no Google')
    expect(screen.getByText('Concluído')).toBeInTheDocument()
    expect(screen.getByText('1 novo(s) · 1 existente(s) · 1 erro(s)')).toBeInTheDocument()
  })

  it('avisa quando o servidor não termina dentro do tempo da tela', () => {
    render(<SyncProgress request={request({ status: 'pendente' })} isLive watch="tempo-esgotado" />)

    expect(screen.getByRole('log')).toHaveTextContent('O servidor ainda não terminou.')
  })

  it('o registro da última sincronização aparece sem as etapas', () => {
    render(
      <SyncProgress
        request={request({ status: 'erro', log: [{ level: 'erro', text: 'Planilha não encontrada.' }] })}
        isLive={false}
        watch="acompanhando"
      />,
    )

    expect(screen.queryByText('Pedido enviado')).not.toBeInTheDocument()
    expect(screen.getByText('Registro da última sincronização manual')).toBeInTheDocument()
    expect(screen.getByRole('log')).toHaveTextContent('[ERRO]Planilha não encontrada.')
  })
})
