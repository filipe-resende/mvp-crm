import type { FunnelStageRow } from '../../types/reports'
import { formatPercentage, SALE_STAGE_ID } from '../../utils/reports'
import { reportCardClass } from './report-styles'
import { CsvButton, PdfButton, ReportSectionHeader } from './report-section-header'

const VISIT_STAGE_IDS = new Set(['visita-agendada', 'visita-realizada'])
const NO_SHOW_STAGE_ID = 'nao-compareceu'

function barClass(stageId: string): string {
  if (stageId === SALE_STAGE_ID) return 'bg-success'
  if (stageId === NO_SHOW_STAGE_ID) return 'bg-warning'
  if (VISIT_STAGE_IDS.has(stageId)) return 'bg-accent'
  return 'bg-light-primary'
}

function conversionClass(row: FunnelStageRow): string {
  if (row.stage.id === SALE_STAGE_ID) return 'text-success'
  if (row.stage.id === NO_SHOW_STAGE_ID) return 'text-warning'
  if ((row.conversion ?? 100) > 100) return 'text-success'
  return 'text-light-primary'
}

interface FunnelSectionProps {
  rows: FunnelStageRow[]
  onExportCsv: () => void
}

function FunnelSection({ rows, onExportCsv }: FunnelSectionProps) {
  return (
    <section className={reportCardClass}>
      <ReportSectionHeader
        title={`1. Funil de Vendas Completo (${rows.length} Etapas)`}
        subtitle="Volume de leads em cada etapa, participação sobre o total e taxa de conversão direta da etapa imediatamente anterior."
      >
        <CsvButton onClick={onExportCsv} />
        <PdfButton label="Baixar PDF" />
      </ReportSectionHeader>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5">
        {rows.map((row, index) => {
          const isSale = row.stage.id === SALE_STAGE_ID
          return (
            <div
              key={row.stage.id}
              className={`flex flex-col gap-1 p-2.5 rounded-md border ${
                isSale
                  ? 'bg-success-container/35 border-success/40'
                  : 'bg-light-surface-container-low/60 border-light-outline-variant/35'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-body-sm">
                <span className="font-medium text-light-on-surface">
                  <span className="inline-block w-5 text-light-on-surface-variant tabular-nums">{index + 1}</span>{' '}
                  {row.stage.name}
                </span>
                <span className="font-semibold text-light-on-surface tabular-nums text-right">
                  {row.count} leads{' '}
                  <span className="font-normal text-light-on-surface-variant">
                    · {formatPercentage(row.share)} do total ·
                  </span>{' '}
                  <span className={conversionClass(row)}>Conv. {formatPercentage(row.conversion ?? 100)}</span>
                </span>
              </div>
              <div className="h-2 rounded-full bg-light-surface-variant overflow-hidden">
                <div
                  className={`h-full rounded-full ${barClass(row.stage.id)}`}
                  style={{ width: `${row.barWidth}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default FunnelSection
