interface BarRowStyle {
  bar: string
  label?: string
  value?: string
}

export const funnelRowStyles: Record<string, BarRowStyle> = {
  'lead-recebido': { bar: 'bg-light-primary' },
  'tentativa-contato': { bar: 'bg-warning' },
  'conversa-iniciada': { bar: 'bg-light-primary-container' },
  retorno: { bar: 'bg-accent' },
  'follow-up': { bar: 'bg-light-primary/70' },
  agendar: { bar: 'bg-accent' },
  'visita-agendada': { bar: 'bg-success' },
  'nao-compareceu': { bar: 'bg-light-error/70' },
  'visita-realizada': { bar: 'bg-success' },
  'proposta-apresentada': { bar: 'bg-light-secondary' },
  'negociacao-pasta': { bar: 'bg-light-secondary-container' },
  reserva: { bar: 'bg-light-tertiary' },
  'venda-concluida': {
    bar: 'bg-light-primary',
    label: 'font-semibold text-light-primary',
    value: 'font-bold text-light-primary',
  },
  ativacoes: { bar: 'bg-success/50', value: 'text-light-on-surface-variant' },
  'lead-perdido': {
    bar: 'bg-light-error',
    label: 'text-light-error',
    value: 'text-light-error',
  },
}

export const originRowStyles: Record<string, BarRowStyle> = {
  'meta-ads': { bar: 'bg-light-primary' },
  'lead-outro-corretor': { bar: 'bg-light-primary-container' },
  'base-discador': { bar: 'bg-light-primary/70' },
  'lead-mvp': { bar: 'bg-light-primary/70' },
  bolsao: { bar: 'bg-accent' },
  indicacao: { bar: 'bg-warning' },
  outros: { bar: 'bg-success' },
  'lead-gerente': { bar: 'bg-light-tertiary' },
}

export const DEFAULT_ROW_STYLE: BarRowStyle = { bar: 'bg-light-secondary' }
