import type { LeadHistoryEntry } from '../../types/manager'
import { idleDays, NO_BROKER_LABEL, type ReportLookups } from '../../utils/reports'
import { reportCardClass, tableBodyClass, tableHeadRowClass, tableWrapperClass } from './report-styles'

interface OldestLeadsTableProps {
  leads: LeadHistoryEntry[]
  lookups: ReportLookups
  now: Date
  onOpenLead: (lead: LeadHistoryEntry) => void
}

function OldestLeadsTable({ leads, lookups, now, onOpenLead }: OldestLeadsTableProps) {
  return (
    <section className={reportCardClass}>
      <div className="flex flex-col gap-0.5">
        <h2 className="font-headline text-headline-md text-light-on-surface">
          Ranking dos Leads Mais Velhos Parados na Etapa Atual
        </h2>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Contatos parados há mais tempo sem mudança de estágio ou interação — prioridade para redistribuição ou reativação
        </p>
      </div>

      <div className={tableWrapperClass}>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className={tableHeadRowClass}>
              <th className="py-2.5 px-3 font-semibold">Lead</th>
              <th className="py-2.5 px-3 font-semibold">Telefone</th>
              <th className="py-2.5 px-3 font-semibold">Etapa Atual</th>
              <th className="py-2.5 px-3 font-semibold">Corretor Responsável</th>
              <th className="py-2.5 px-3 font-semibold text-right">Dias Parado</th>
              <th className="py-2.5 px-3 font-semibold text-right print:hidden">Ação</th>
            </tr>
          </thead>
          <tbody className={tableBodyClass}>
            {leads.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 px-3 text-center text-light-on-surface-variant">
                  Nenhum lead parado no período.
                </td>
              </tr>
            )}
            {leads.map((lead) => (
              <tr key={lead.id}>
                <td className="py-2 px-3 font-medium text-light-on-surface">{lead.name}</td>
                <td className="py-2 px-3">{lead.phone}</td>
                <td className="py-2 px-3">{lookups.stageNames.get(lead.stageId) ?? lead.stageId}</td>
                <td className="py-2 px-3">
                  {lead.brokerId ? (lookups.brokerNames.get(lead.brokerId) ?? lead.brokerId) : NO_BROKER_LABEL}
                </td>
                <td className="py-2 px-3 text-right font-semibold text-light-error">{idleDays(lead, now)} dias</td>
                <td className="py-2 px-3 text-right print:hidden">
                  <button
                    type="button"
                    onClick={() => onOpenLead(lead)}
                    className="min-w-[92px] px-2.5 py-1 rounded-sm bg-light-primary text-light-on-primary text-label-sm hover:opacity-90"
                  >
                    Abrir Lead
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default OldestLeadsTable
