import { formatInteger, formatPercent } from './dashboard-format'
import type { FunnelLayer } from './funnel-metrics'
import { DEFAULT_LAYER_STYLE, FUNNEL_SHAPES, funnelLayerStyles } from './funnel-styles'

interface FunnelChartProps {
  title: string
  periodLabel: string
  layers: FunnelLayer[]
}

function FunnelChart({ title, periodLabel, layers }: FunnelChartProps) {
  const visibleLayers = layers.slice(0, FUNNEL_SHAPES.length)
  const ariaLabel = `Funil de conversão de ${visibleLayers.length} etapas: ${visibleLayers
    .map((layer) => `${formatInteger(layer.count)} ${layer.label.toLowerCase()}`)
    .join(', ')}`

  return (
    <section
      aria-label="Funil de conversão visual"
      className="xl:col-span-7 p-5 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-col gap-5"
    >
      <header className="flex flex-col items-center text-center gap-0.5">
        <span className="font-mono text-mono-sm uppercase tracking-wider text-light-primary">
          {periodLabel}
        </span>
        <h2 className="font-headline text-title-lg text-light-on-surface">{title}</h2>
      </header>

      <div className="w-full flex justify-center">
        <svg viewBox="0 0 500 325" className="w-full max-w-[490px] h-auto" role="img" aria-label={ariaLabel}>
          {visibleLayers.map((layer, index) => {
            const shape = FUNNEL_SHAPES[index]
            const next = visibleLayers[index + 1]
            const style = funnelLayerStyles[layer.id] ?? DEFAULT_LAYER_STYLE
            return (
              <g key={layer.id}>
                <polygon points={shape.points} className={style.shape} fill="currentColor" />
                <text
                  x="210"
                  y={shape.valueY}
                  textAnchor="middle"
                  className="fill-white font-headline font-bold"
                  fontSize="18"
                >
                  {formatInteger(layer.count)}
                </text>
                {next && (
                  <text
                    x={shape.arrowX}
                    y={shape.arrowY}
                    className="fill-light-on-surface-variant font-mono"
                    fontSize="12"
                  >
                    {next.conversion === null ? '—' : formatPercent(next.conversion)} ➔
                  </text>
                )}
              </g>
            )
          })}

          <ellipse cx="210" cy="312" rx="34" ry="8" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-light-primary/40" />
          <ellipse cx="210" cy="312" rx="18" ry="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-light-primary/60" />
          <circle cx="210" cy="312" r="2.5" fill="currentColor" className="text-light-primary" />
        </svg>
      </div>

      <ul className="flex flex-col divide-y divide-light-outline-variant/25 pt-2">
        {visibleLayers.map((layer, index) => {
          const style = funnelLayerStyles[layer.id] ?? DEFAULT_LAYER_STYLE
          return (
            <li key={layer.id} className="flex items-center justify-between py-2.5 gap-2">
              <div className="flex items-center gap-2.5">
                <span className={`w-3 h-3 rounded-xs shrink-0 ${style.swatch}`} aria-hidden="true" />
                <span className={`font-body text-body-md ${style.legendLabel ?? 'text-light-on-surface'}`}>
                  {layer.label}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono text-mono-sm font-semibold tabular-nums ${style.legendValue ?? 'text-light-on-surface'}`}
                >
                  {formatInteger(layer.count)}
                </span>
                {index === 0 ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary font-mono text-mono-sm">
                    topo
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-mono text-mono-sm">
                    —
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default FunnelChart
