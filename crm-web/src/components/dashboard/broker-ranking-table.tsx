import { formatCompactCurrency, formatDecimal, formatInteger, formatRate } from './dashboard-format'
import type { BrokerDiagnosis, BrokerRankingRow } from './manager-metrics'

const diagnosisPills: Record<BrokerDiagnosis, { label: string; className: string }> = {
  alta: { label: 'Alta Performance', className: 'bg-success-container text-on-success-container' },
  ajuda: {
    label: 'Precisa de Ajuda',
    className: 'bg-light-error-container text-light-on-error-container',
  },
  estavel: { label: 'Estável', className: 'bg-light-surface-container text-light-on-surface-variant' },
}

const conversionClasses: Record<BrokerDiagnosis, string> = {
  alta: 'font-semibold text-success',
  ajuda: 'text-light-error',
  estavel: '',
}

const HEADERS: { label: string; numeric: boolean }[] = [
  { label: '#', numeric: false },
  { label: 'Corretor', numeric: false },
  { label: 'Leads', numeric: true },
  { label: 'Agend.', numeric: true },
  { label: 'Visitas', numeric: true },
  { label: 'Negoc.', numeric: true },
  { label: 'Vendas', numeric: true },
  { label: 'Conv. Visita → Venda', numeric: true },
  { label: 'Ticket Médio', numeric: true },
  { label: 'Tempo Médio', numeric: true },
  { label: 'Diagnóstico', numeric: true },
]

const numericCell = 'py-2.5 px-2 font-mono text-mono-sm text-right tabular-nums'

function BrokerRankingTable({ rows }: { rows: BrokerRankingRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="py-6 text-center font-body text-body-md text-light-on-surface-variant">
        Nenhum corretor com movimentação no período selecionado.
      </p>
    )
  }

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-light-outline-variant/40 text-light-on-surface-variant">
            {HEADERS.map((header) => (
              <th
                key={header.label}
                scope="col"
                className={`py-2.5 px-2 font-body text-label-sm uppercase tracking-wider ${header.numeric ? 'text-right' : ''}`}
              >
                {header.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-light-outline-variant/25 font-body text-body-sm">
          {rows.map((row, index) => {
            const isLeader = index === 0 && row.totals.sales > 0
            const pill = diagnosisPills[row.diagnosis]
            return (
              <tr key={row.broker.id} className={isLeader ? 'bg-success-container/20' : undefined}>
                <td
                  className={`py-2.5 px-2 font-mono text-mono-sm ${isLeader ? 'font-semibold text-light-primary' : 'text-light-on-surface-variant'}`}
                >
                  #{index + 1}
                </td>
                <td className="py-2.5 px-2 font-medium text-light-on-surface">{row.broker.name}</td>
                <td className={numericCell}>{formatInteger(row.totals.leads)}</td>
                <td className={numericCell}>{formatInteger(row.totals.scheduled)}</td>
                <td className={numericCell}>{formatInteger(row.totals.visits)}</td>
                <td className={numericCell}>{formatInteger(row.totals.negotiation)}</td>
                <td className={`${numericCell} ${isLeader ? 'font-semibold text-success' : ''}`}>
                  {formatInteger(row.totals.sales)}
                </td>
                <td className={`${numericCell} ${conversionClasses[row.diagnosis]}`}>
                  {row.visitConversion === null ? '—' : formatRate(row.visitConversion)}
                </td>
                <td className={numericCell}>
                  {row.averageTicket === null ? '—' : formatCompactCurrency(row.averageTicket)}
                </td>
                <td className={numericCell}>
                  {row.averageResponseDays === null
                    ? '—'
                    : `${formatDecimal(row.averageResponseDays)} dias`}
                </td>
                <td className="py-2.5 px-2 text-right">
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-body text-label-sm whitespace-nowrap ${pill.className}`}
                  >
                    {pill.label}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default BrokerRankingTable
