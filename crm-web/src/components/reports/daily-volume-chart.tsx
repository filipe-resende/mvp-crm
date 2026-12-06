import type { DailyVolumePoint } from '../../types/reports'
import { buildAxisTicks, formatDayMonth, pickAxisLabels } from '../../utils/reports'
import { reportCardClass } from './report-styles'

interface DailyVolumeChartProps {
  points: DailyVolumePoint[]
  periodLabel: string
}

function DailyVolumeChart({ points, periodLabel }: DailyVolumeChartProps) {
  const ticks = buildAxisTicks(Math.max(0, ...points.map((point) => point.count)))
  const top = ticks[0] ?? 1
  const labels = pickAxisLabels(points)

  return (
    <section className={reportCardClass}>
      <div className="flex flex-col gap-0.5">
        <h2 className="font-headline text-headline-md text-light-on-surface">Volume de Entrada de Leads por Dia</h2>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Evolução diária de novos leads que entraram no CRM no período ({periodLabel})
        </p>
      </div>

      <div className="flex gap-3 items-end pt-2">
        <div className="flex flex-col justify-between h-44 text-right font-body text-label-sm text-light-on-surface-variant tabular-nums pr-1 select-none">
          {ticks.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
        <div
          className="flex-1 grid gap-1 items-end h-44 border-b border-l border-light-outline-variant/50 px-2 pt-2"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, points.length)}, minmax(0, 1fr))` }}
        >
          {points.map((point, index) => (
            <div key={point.date} className="flex flex-col items-center justify-end h-full">
              <div
                className={`w-full rounded-t-sm ${
                  index === points.length - 1
                    ? 'bg-accent hover:opacity-90'
                    : 'bg-light-primary/80 hover:bg-light-primary'
                }`}
                style={{ height: `${(point.count / top) * 100}%` }}
                title={`${formatDayMonth(point.date)}: ${point.count} leads`}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="pl-8 flex items-center justify-between font-body text-label-sm text-light-on-surface-variant tabular-nums">
        {labels.map((point) => (
          <span key={point.date}>{formatDayMonth(point.date)}</span>
        ))}
      </div>
    </section>
  )
}

export default DailyVolumeChart
