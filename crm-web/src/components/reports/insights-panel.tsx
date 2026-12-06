import type { ReportInsight } from '../../types/reports'
import { listButtonPrimaryClass, listButtonSecondaryClass, reportCardClass } from './report-styles'

interface InsightsPanelProps {
  insights: ReportInsight[]
  onShowLeads: (insight: ReportInsight) => void
}

function InsightsPanel({ insights, onShowLeads }: InsightsPanelProps) {
  return (
    <section className={reportCardClass}>
      <div className="flex flex-col gap-0.5">
        <h2 className="font-headline text-headline-md text-light-on-surface">
          Painel de Insights Inteligentes &amp; Alertas de Possíveis Perdas
        </h2>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Detecção automática baseada em regras de negócio para prevenir perda de negócios e acelerar o atendimento
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {insights.length === 0 && (
          <p className="py-4 text-center font-body text-body-sm text-light-on-surface-variant">
            Nenhum alerta no período. A operação está em dia.
          </p>
        )}
        {insights.map((insight) => {
          const isHigh = insight.severity === 'alto'
          return (
            <article
              key={insight.id}
              className={`p-4 rounded-md border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                isHigh ? 'bg-light-error-container/30 border-light-error/30' : 'bg-warning-container/35 border-warning/40'
              }`}
            >
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-body text-title-md text-light-on-surface font-semibold">{insight.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                      isHigh ? 'bg-light-error text-light-on-error' : 'bg-warning text-on-warning'
                    }`}
                  >
                    {isHigh ? 'Risco Alto' : 'Atenção'}
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">{insight.description}</p>
                <p className="font-body text-body-sm text-light-on-surface">
                  <strong>Ação Recomendada:</strong> {insight.action}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <span className="font-body text-label-md text-light-on-surface-variant tabular-nums">
                  {insight.leads.length} contato(s) impactado(s)
                </span>
                <button
                  type="button"
                  onClick={() => onShowLeads(insight)}
                  className={isHigh ? listButtonPrimaryClass : listButtonSecondaryClass}
                >
                  Ver Lista de Leads ({insight.leads.length})
                </button>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export default InsightsPanel
