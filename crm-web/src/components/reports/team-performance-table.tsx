import type { BrokerReportRow } from '../../types/reports'
import { formatElapsed, formatPercentage, getRiskBadge, type RiskBadge } from '../../utils/reports'
import { reportCardClass, tableBodyClass, tableHeadRowClass, tableWrapperClass } from './report-styles'

const COLUMNS = ['Leads Atribuídos', 'Ativos', 'Vendas Fechadas', '% Conversão', 'Tempo 1º Contato', 'Parados (>5d)', 'Ação']

const BADGE_CLASS: Record<RiskBadge['tone'], string> = {
  ok: 'bg-success-container text-on-success-container',
  warning: 'bg-warning-container text-on-warning-container',
  error: 'bg-light-error-container text-light-on-error-container',
}

function TeamPerformanceTable({ rows }: { rows: BrokerReportRow[] }) {
  return (
    <section className={reportCardClass}>
      <div className="flex flex-col gap-0.5">
        <h2 className="font-headline text-headline-md text-light-on-surface">
          Performance da Equipe: Desempenho Comercial por Corretor
        </h2>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Leads atribuídos, vendas fechadas, taxa de conversão, tempo médio de primeiro contato e leads parados por corretor
        </p>
      </div>

      <div className={tableWrapperClass}>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className={tableHeadRowClass}>
              <th className="py-2.5 px-3 font-semibold">Posição / Corretor</th>
              {COLUMNS.map((column) => (
                <th key={column} className="py-2.5 px-3 font-semibold text-right">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={tableBodyClass}>
            {rows.map((row, index) => {
              const badge = getRiskBadge(row.atRisk)
              return (
                <tr key={row.brokerId}>
                  <td className="py-2 px-3 font-medium text-light-on-surface">
                    {index + 1}º {row.name}
                  </td>
                  <td className="py-2 px-3 text-right">{row.leads}</td>
                  <td className="py-2 px-3 text-right">{row.active}</td>
                  <td className={`py-2 px-3 text-right ${row.sales > 0 ? 'font-semibold text-success' : ''}`}>
                    {row.sales}
                  </td>
                  <td className="py-2 px-3 text-right">{formatPercentage(row.conversion)}</td>
                  <td className="py-2 px-3 text-right">{formatElapsed(row.firstContactMs)}</td>
                  <td className="py-2 px-3 text-right">{row.stalled > 0 ? `${row.stalled} leads` : '0'}</td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    <span
                      className={`inline-block whitespace-nowrap px-2.5 py-0.5 rounded-full text-label-sm ${BADGE_CLASS[badge.tone]}`}
                    >
                      {badge.label}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default TeamPerformanceTable
