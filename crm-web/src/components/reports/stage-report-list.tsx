import type { StageReportRow } from '../../types/reports'
import { formatPercentage, formatStageAverage, LOST_STAGE_ID, SALE_STAGE_ID } from '../../utils/reports'
import { reportCardClass } from './report-styles'

const BAR_COLORS = [
  'bg-sky-500',
  'bg-indigo-500',
  'bg-purple-500',
  'bg-pink-500',
  'bg-cyan-500',
  'bg-orange-500',
  'bg-amber-500',
  'bg-warning',
  'bg-teal-500',
  'bg-emerald-500',
  'bg-blue-500',
  'bg-light-outline-variant',
  'bg-success',
  'bg-violet-500',
  'bg-light-error',
]

type Variant = 'default' | 'bottleneck' | 'sale' | 'lost'

const STYLES: Record<
  Variant,
  { article: string; circle: string; title: string; count: string; share: string; pill: string; button: string; track: string }
> = {
  default: {
    article: 'bg-light-surface-container-lowest/85 border-light-outline-variant/50',
    circle: 'bg-light-surface-container text-light-on-surface-variant border border-light-outline-variant/40',
    title: 'text-light-on-surface',
    count: 'text-light-on-surface',
    share: 'text-light-on-surface-variant',
    pill: 'bg-light-surface-container-low border-light-outline-variant/50 text-light-on-surface-variant',
    button: 'text-light-primary hover:bg-light-surface-variant font-medium',
    track: 'bg-light-surface-variant/70',
  },
  bottleneck: {
    article: 'bg-warning-container/25 border-warning/60',
    circle: 'bg-light-surface-container-lowest text-on-warning-container border border-warning/50',
    title: 'text-light-on-surface',
    count: 'text-light-on-surface',
    share: 'text-light-on-surface-variant',
    pill: 'bg-light-surface-container-lowest/90 border-light-outline-variant/50 text-light-on-surface-variant',
    button: 'text-light-primary hover:bg-light-surface-container-lowest font-semibold',
    track: 'bg-light-surface-container-lowest/80',
  },
  sale: {
    article: 'bg-success-container/25 border-success/40',
    circle: 'bg-success text-on-success',
    title: 'text-on-success-container',
    count: 'text-on-success-container',
    share: 'opacity-80',
    pill: 'bg-light-surface-container-lowest/90 border-success/30 text-on-success-container',
    button: 'text-success hover:bg-success-container/50 font-semibold',
    track: 'bg-success/20',
  },
  lost: {
    article: 'bg-light-error-container/20 border-light-error/35',
    circle: 'bg-light-error text-light-on-error',
    title: 'text-light-on-error-container',
    count: 'text-light-error',
    share: 'text-light-on-error-container',
    pill: 'bg-light-surface-container-lowest/90 border-light-error/30 text-light-on-error-container',
    button: 'text-light-error hover:bg-light-error-container/50 font-semibold',
    track: 'bg-light-error-container/50',
  },
}

function variantOf(row: StageReportRow, bottleneckId: string | null): Variant {
  if (row.stage.id === SALE_STAGE_ID) return 'sale'
  if (row.stage.id === LOST_STAGE_ID) return 'lost'
  return row.stage.id === bottleneckId ? 'bottleneck' : 'default'
}

interface StageReportListProps {
  rows: StageReportRow[]
  bottleneckId: string | null
  onShowLeads: (row: StageReportRow) => void
}

function StageReportList({ rows, bottleneckId, onShowLeads }: StageReportListProps) {
  return (
    <section className={reportCardClass}>
      <div className="flex flex-col gap-0.5">
        <h2 className="font-headline text-headline-md text-light-on-surface">
          Relatório Detalhado de Cada Etapa do Pipeline ({rows.length} Estágios Oficiais)
        </h2>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Volume exato de leads, tempo médio de permanência, conversão para o próximo estágio e contagem de leads parados
        </p>
      </div>

      <div className="flex flex-col gap-2.5">
        {rows.map((row, index) => {
          const variant = variantOf(row, bottleneckId)
          const style = STYLES[variant]
          const isFinal = variant === 'sale' || variant === 'lost'
          return (
            <article key={row.stage.id} className={`px-4 py-3 rounded-md border flex flex-col gap-2.5 ${style.article}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`w-6 h-6 rounded-full font-mono text-label-sm inline-flex items-center justify-center shrink-0 ${style.circle}`}
                  >
                    {index + 1}
                  </span>
                  <h3 className={`font-body text-title-md font-semibold ${style.title}`}>{row.stage.name}</h3>
                  {variant === 'bottleneck' && (
                    <span className="px-2 py-0.5 rounded-full bg-warning text-on-warning font-body text-label-sm font-semibold">
                      Gargalo
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 font-body text-body-sm tabular-nums">
                  <span className={`font-semibold mr-1 ${style.count}`}>
                    {row.count} <span className={`font-normal ${style.share}`}>({formatPercentage(row.share)})</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-label-sm ${style.pill}`}
                  >
                    <span className="material-symbols-outlined text-body-sm" aria-hidden="true">schedule</span>
                    Média:{' '}
                    <strong className={isFinal ? undefined : 'text-light-on-surface'}>
                      {formatStageAverage(row.averageMs)}
                    </strong>
                  </span>
                  {row.advance !== null && (
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-on-warning-container text-label-sm ${
                        variant === 'bottleneck'
                          ? 'bg-warning-container/60 border-warning/40'
                          : 'bg-warning-container/40 border-warning/30'
                      }`}
                    >
                      Avanço: {formatPercentage(row.advance)}
                    </span>
                  )}
                  {!isFinal && row.stalled > 0 && (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-light-error/30 text-light-on-error-container text-label-sm font-medium ${
                        variant === 'bottleneck' ? 'bg-light-error-container/60' : 'bg-light-error-container/50'
                      }`}
                    >
                      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">warning</span>
                      {row.stalled} parados &gt;5d
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onShowLeads(row)}
                    className={`ml-1 px-2 py-0.5 rounded-sm font-body text-label-md whitespace-nowrap print:hidden ${style.button}`}
                  >
                    Ver Leads ({row.count})
                  </button>
                </div>
              </div>
              <div className={`w-full h-2 rounded-full overflow-hidden ${style.track}`}>
                <div
                  className={`h-full rounded-full ${BAR_COLORS[index % BAR_COLORS.length] ?? 'bg-light-primary'}`}
                  style={{ width: `${row.share}%` }}
                />
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export default StageReportList
