/**
 * Visão do corretor no pipeline ("Meu Pipeline", modelo `corretores/meu_pipeline`): as etapas são as mesmas da
 * gerência, mas a primeira se chama "Lead Recebido", a Tentativa de Contato mostra a cadência e os cabeçalhos têm
 * outras cores. A coluna "Lead Perdido" mostra só os mais recentes.
 */
export interface BrokerStageView {
  name?: string
  subtitle?: string
  header: string
  badge: string
}

const neutral: BrokerStageView = {
  header: 'bg-light-surface-container-high text-light-on-surface',
  badge: 'bg-light-surface-container-lowest text-light-on-surface',
}

export const BROKER_STAGE_VIEW: Record<string, BrokerStageView> = {
  encaminhar: {
    name: 'Lead Recebido',
    header: 'bg-light-inverse-surface text-light-inverse-on-surface',
    badge: 'bg-light-inverse-on-surface/20 text-light-inverse-on-surface',
  },
  'tentativa-contato': {
    subtitle: 'Cadência',
    header: 'bg-light-primary text-light-on-primary',
    badge: 'bg-light-on-primary/20 text-light-on-primary',
  },
  'conversa-iniciada': neutral,
  retorno: {
    header: 'bg-warning-container text-on-warning-container',
    badge: 'bg-light-surface-container-lowest/80 text-on-warning-container',
  },
  'follow-up': {
    header: 'bg-light-primary-container text-light-on-primary',
    badge: 'bg-light-on-primary/20 text-light-on-primary',
  },
  agendar: {
    header: 'bg-accent text-light-on-surface',
    badge: 'bg-light-surface-container-lowest/80 text-light-on-surface',
  },
  'visita-agendada': {
    header: 'bg-success-container text-on-success-container',
    badge: 'bg-light-surface-container-lowest/80 text-on-success-container',
  },
  'nao-compareceu': {
    header: 'bg-light-error-container text-light-on-error-container',
    badge: 'bg-light-surface-container-lowest/80 text-light-on-error-container',
  },
  'visita-realizada': neutral,
  'proposta-apresentada': neutral,
  'negociacao-pasta': neutral,
  reserva: neutral,
  'venda-concluida': {
    header: 'bg-success text-light-on-primary',
    badge: 'bg-light-on-primary/20 text-light-on-primary',
  },
  ativacoes: neutral,
  'lead-perdido': {
    header: 'bg-light-surface-container text-light-on-surface-variant',
    badge: 'bg-light-surface-container-lowest text-light-on-surface-variant',
  },
}

export const LOST_STAGE_ID = 'lead-perdido'

/** Quantos leads perdidos aparecem na coluna; o resto vira "+ N leads perdidos nesta etapa". */
export const LOST_STAGE_PREVIEW = 6
