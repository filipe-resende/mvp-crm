import type { StageReportRow } from '../../types/reports'
import { formatStageAverage, getStageActionTip } from '../../utils/reports'

interface BottleneckCardProps {
  row: StageReportRow
  onShowLeads: () => void
}

function BottleneckCard({ row, onShowLeads }: BottleneckCardProps) {
  const average = formatStageAverage(row.averageMs)
  return (
    <section
      aria-label="Gargalo Atual Identificado no Pipeline"
      className="p-5 rounded-lg bg-warning-container/45 border border-warning/40 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="material-symbols-outlined text-title-lg text-on-warning-container" aria-hidden="true">warning</span>
          <h2 className="font-headline text-title-lg text-on-warning-container">Gargalo Atual Identificado no Pipeline</h2>
          <span className="px-2.5 py-0.5 rounded-full bg-warning text-on-warning font-body text-label-sm">
            Prioridade Gerencial
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-body text-body-md text-on-warning-container">
          <span className="font-semibold">Etapa: {row.stage.name}</span>
          <span className="px-2 py-0.5 rounded-full bg-light-surface-container-lowest/80 text-on-warning-container font-mono text-mono-sm tabular-nums">
            {row.count} leads retidos
          </span>
          <span className="px-2 py-0.5 rounded-full bg-light-surface-container-lowest/80 text-on-warning-container font-mono text-mono-sm tabular-nums">
            Tempo médio: {average}
          </span>
        </div>
        <p className="font-body text-body-sm text-on-warning-container">
          Maior retenção do fluxo: {row.count} leads na etapa, com tempo médio de {average}.
        </p>
        <p className="font-body text-body-sm text-on-warning-container font-medium">
          Dica de Ação: {getStageActionTip(row.stage.id)}
        </p>
      </div>

      <button
        type="button"
        onClick={onShowLeads}
        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-md shadow-sm hover:opacity-90 transition-opacity print:hidden"
      >
        <span className="material-symbols-outlined text-body-md" aria-hidden="true">visibility</span>
        <span>Ver {row.count} Leads Desta Etapa</span>
      </button>
    </section>
  )
}

export default BottleneckCard
