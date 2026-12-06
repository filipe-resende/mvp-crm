import type { BrokerReportRow } from '../../types/reports'
import { formatElapsed, formatPercentage } from '../../utils/reports'
import { reportCardClass, tableBodyClass, tableHeadRowClass, tableWrapperClass } from './report-styles'
import { CsvButton, PdfButton, ReportSectionHeader } from './report-section-header'

const COLUMNS = [
  'Leads Recebidos',
  'Em Atendimento',
  'Visitas',
  'Vendas',
  '% Conversão',
  'Tempo 1º Contato',
  'Relatório do Corretor',
]

interface BrokerRankingTableProps {
  rows: BrokerReportRow[]
  onExportCsv: () => void
  onPrintBroker: (brokerId: string) => void
}

function BrokerRankingTable({ rows, onExportCsv, onPrintBroker }: BrokerRankingTableProps) {
  return (
    <section className={reportCardClass}>
      <ReportSectionHeader
        title="2. Ranking por Corretor"
        subtitle="Métricas detalhadas de atendimento por profissional, taxa de conversão e tempo de resposta. Com download do relatório individual de cada corretor."
      >
        <CsvButton onClick={onExportCsv} />
        <PdfButton label="Baixar Ranking PDF" />
      </ReportSectionHeader>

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
            {rows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length + 1} className="py-6 px-3 text-center text-light-on-surface-variant">
                  Nenhum corretor encontrado.
                </td>
              </tr>
            )}
            {rows.map((row, index) => (
              <tr key={row.brokerId}>
                <td className="py-2 px-3 font-medium text-light-on-surface">
                  {index + 1}º {row.name}
                </td>
                <td className="py-2 px-3 text-right">{row.leads}</td>
                <td className="py-2 px-3 text-right">{row.active}</td>
                <td className="py-2 px-3 text-right">{row.visits}</td>
                <td className={`py-2 px-3 text-right ${row.sales > 0 ? 'font-semibold text-success' : ''}`}>
                  {row.sales}
                </td>
                <td className="py-2 px-3 text-right">{formatPercentage(row.conversion)}</td>
                <td className="py-2 px-3 text-right">{formatElapsed(row.firstContactMs)}</td>
                <td className="py-2 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onPrintBroker(row.brokerId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-variant text-label-sm print:hidden"
                  >
                    PDF do Corretor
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

export default BrokerRankingTable
