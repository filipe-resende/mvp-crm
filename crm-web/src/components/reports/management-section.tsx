import type { StalledByBroker } from '../../types/reports'
import { listButtonPrimaryClass, listButtonSecondaryClass, reportCardClass } from './report-styles'
import { CsvButton, PdfButton, ReportSectionHeader } from './report-section-header'

interface ManagementSectionProps {
  stalledTotal: number
  stalledByBroker: StalledByBroker[]
  overdueCount: number
  redistributedCount: number
  onExportCsv: () => void
  onShowStalled: () => void
  onShowOverdue: () => void
  onShowRedistributed: () => void
}

function ManagementSection({
  stalledTotal,
  stalledByBroker,
  overdueCount,
  redistributedCount,
  onExportCsv,
  onShowStalled,
  onShowOverdue,
  onShowRedistributed,
}: ManagementSectionProps) {
  return (
    <section className={reportCardClass}>
      <ReportSectionHeader
        title="4. Gestão Comercial: Gargalos e Leads Parados"
        subtitle="Controle ativo de leads sem interação há mais de 5 dias, follow-ups atrasados e histórico de redistribuição da roleta."
      >
        <CsvButton onClick={onExportCsv} />
        <PdfButton label="Baixar PDF Gestão" />
      </ReportSectionHeader>

      <div className="flex flex-col gap-3">
        <article className="p-4 rounded-md bg-light-error-container/25 border border-light-error/30 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-body text-title-md text-light-on-surface font-semibold">
                Leads Parados há mais de 5 dias ({stalledTotal})
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Leads ativos sem nenhum registro de interação recente sob responsabilidade do corretor
              </p>
            </div>
            <button type="button" onClick={onShowStalled} className={listButtonPrimaryClass}>
              Ver lista completa
            </button>
          </div>
          {stalledByBroker.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {stalledByBroker.map((row) => (
                <div
                  key={row.brokerId ?? 'sem-corretor'}
                  className="flex items-center justify-between px-3 py-2 rounded-sm bg-light-surface-container-lowest/80 border border-light-outline-variant/40 text-body-sm"
                >
                  <span className="truncate text-light-on-surface">{row.name}</span>
                  <span className="font-semibold text-light-error tabular-nums shrink-0 ml-2">
                    {row.count} parados
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <article className="p-4 rounded-md bg-warning-container/35 border border-warning/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-body text-title-md text-light-on-surface font-semibold">
                Follow-ups / Tarefas Vencidas ({overdueCount})
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Tarefas programadas com data de vencimento anterior a hoje que ainda não foram concluídas
              </p>
            </div>
            <button type="button" onClick={onShowOverdue} className={listButtonSecondaryClass}>
              Ver lista completa
            </button>
          </article>

          <article className="p-4 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-body text-title-md text-light-on-surface font-semibold">
                Leads Redistribuídos no Sistema ({redistributedCount})
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Leads transferidos entre corretores ou distribuídos pela roleta do dia
              </p>
            </div>
            <button type="button" onClick={onShowRedistributed} className={listButtonSecondaryClass}>
              Ver lista completa
            </button>
          </article>
        </div>
      </div>
    </section>
  )
}

export default ManagementSection
