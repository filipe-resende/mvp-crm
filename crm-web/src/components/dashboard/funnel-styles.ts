interface FunnelLayerStyle {
  /** Cor da camada no SVG (via `currentColor`). */
  shape: string
  swatch: string
  cardValue: string
  legendLabel?: string
  legendValue?: string
}

export const funnelLayerStyles: Record<string, FunnelLayerStyle> = {
  recebidos: { shape: 'text-light-error', swatch: 'bg-light-error', cardValue: 'text-light-on-surface' },
  contato: { shape: 'text-accent', swatch: 'bg-accent', cardValue: 'text-light-primary' },
  agendados: { shape: 'text-success', swatch: 'bg-success', cardValue: 'text-light-on-surface' },
  visitados: {
    shape: 'text-light-primary-container',
    swatch: 'bg-light-primary-container',
    cardValue: 'text-success',
  },
  negociacao: {
    shape: 'text-light-secondary',
    swatch: 'bg-light-secondary',
    cardValue: 'text-on-warning-container',
  },
  compraram: {
    shape: 'text-light-primary',
    swatch: 'bg-light-primary',
    cardValue: 'text-light-primary',
    legendLabel: 'font-semibold text-light-primary',
    legendValue: 'text-light-primary',
  },
}

export const DEFAULT_LAYER_STYLE: FunnelLayerStyle = {
  shape: 'text-light-secondary',
  swatch: 'bg-light-secondary',
  cardValue: 'text-light-on-surface',
}

/** Geometria das 6 camadas do funil, igual ao template (viewBox 500x325). */
export const FUNNEL_SHAPES = [
  { points: '35,10 385,10 361,56 59,56', valueY: 39, arrowX: 392, arrowY: 59 },
  { points: '61,59 359,59 335,105 85,105', valueY: 88, arrowX: 366, arrowY: 108 },
  { points: '87,108 333,108 309,154 111,154', valueY: 137, arrowX: 340, arrowY: 157 },
  { points: '113,157 307,157 283,203 137,203', valueY: 186, arrowX: 314, arrowY: 206 },
  { points: '139,206 281,206 257,252 163,252', valueY: 235, arrowX: 288, arrowY: 255 },
  { points: '165,255 255,255 235,301 185,301', valueY: 284, arrowX: 262, arrowY: 304 },
]
