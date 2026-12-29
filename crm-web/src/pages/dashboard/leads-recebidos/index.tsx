import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { formatInteger, formatRate } from '@/components/dashboard/dashboard-format'
import {
  availableYears,
  buildBuckets,
  buildSheetRows,
  countLeads,
  periodTitle,
  rangeOf,
  shiftDate,
  type PeriodMode,
} from '@/components/dashboard/leads-received-metrics'
import PeriodFilter from '@/components/dashboard/period-filter'
import { fetchLeadsReceived } from '@/services/leads-received.service'
import { seesAllTeams } from '@/services/session.service'
import type { DateRange } from '@/types/date-range'
import type { LeadsReceived } from '@/types/leads-received'
import { toSaoPauloIsoString } from '@/utils/format'

const MODES: { id: PeriodMode; label: string }[] = [
  { id: 'day', label: 'Dia' },
  { id: 'month', label: 'Mês' },
  { id: 'year', label: 'Ano' },
  { id: 'custom', label: 'Período' },
]
const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]
const CURRENT_LABEL = { day: 'Hoje', month: 'Este mês', year: 'Este ano' }
const STEP_LABEL = { day: 'Dia', month: 'Mês', year: 'Ano' }

const panelClass =
  'p-5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-sm flex flex-col gap-4'
const inputClass =
  'px-2.5 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary'
const stepClass =
  'w-9 h-9 inline-flex items-center justify-center rounded-md border border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-container-low'

/** Aba "Leads Recebidos": total geral e por planilha em um dia, mês, ano ou período livre. */
function LeadsReceivedContent() {
  const today = toSaoPauloIsoString(new Date()).slice(0, 10)
  const [data, setData] = useState<LeadsReceived | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [mode, setMode] = useState<PeriodMode>('month')
  const [date, setDate] = useState(today)
  const [custom, setCustom] = useState<DateRange>(() => rangeOf('month', today))

  useEffect(() => {
    let isCancelled = false
    fetchLeadsReceived()
      .then((loaded) => {
        if (isCancelled) return
        setData(loaded)
        setLoadError(false)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [reloadKey])

  if (loadError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md bg-light-error-container text-light-on-error-container border border-light-error/30"
      >
        <span className="font-body text-body-md">Não foi possível carregar os leads recebidos.</span>
        <button
          type="button"
          onClick={() => setReloadKey((key) => key + 1)}
          className="px-3 py-1.5 rounded-md bg-light-error text-light-on-error font-body text-label-md hover:opacity-90"
        >
          Tentar novamente
        </button>
      </div>
    )
  }
  if (!data) return <div className="h-80 rounded-xl skeleton" role="status" aria-label="Carregando os leads recebidos" />

  const range = mode === 'custom' ? custom : rangeOf(mode, date)
  const total = countLeads(data, range)
  const rows = buildSheetRows(data, range)
  const buckets = buildBuckets(data, mode, range)
  const highest = Math.max(1, ...buckets.map((bucket) => bucket.count))
  const title = periodTitle(mode, range)
  const selectedYear = Number(date.slice(0, 4))
  const years = availableYears(data, today)
  if (!years.includes(selectedYear)) years.push(selectedYear)
  years.sort((a, b) => b - a)

  function openBucket(bucketRange: DateRange) {
    setMode(bucketRange.from === bucketRange.to ? 'day' : 'month')
    setDate(bucketRange.from)
  }

  return (
    <>
      <section aria-label="Escolha do período" className={panelClass}>
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Ver por" className="inline-flex p-1 gap-1 rounded-md bg-light-surface-container">
            {MODES.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={mode === option.id}
                onClick={() => setMode(option.id)}
                className={`px-4 py-1.5 rounded-sm font-body text-label-md ${mode === option.id ? 'bg-light-primary text-light-on-primary shadow-sm' : 'text-light-on-surface-variant hover:text-light-on-surface'}`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {mode !== 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-label={`${STEP_LABEL[mode]} anterior`}
                onClick={() => setDate(shiftDate(mode, date, -1))}
                className={stepClass}
              >
                <span className="material-symbols-outlined" aria-hidden="true">chevron_left</span>
              </button>
              {mode === 'day' && (
                <input
                  type="date"
                  aria-label="Dia"
                  value={date}
                  onChange={(event) => event.target.value && setDate(event.target.value)}
                  className={inputClass}
                />
              )}
              {mode === 'month' && (
                <select
                  aria-label="Mês"
                  value={date.slice(5, 7)}
                  onChange={(event) => setDate(`${date.slice(0, 4)}-${event.target.value}-01`)}
                  className={inputClass}
                >
                  {MONTHS.map((name, index) => (
                    <option key={name} value={String(index + 1).padStart(2, '0')}>{name}</option>
                  ))}
                </select>
              )}
              {mode !== 'day' && (
                <select
                  aria-label="Ano"
                  value={selectedYear}
                  onChange={(event) => setDate(`${event.target.value}-${date.slice(5, 7)}-01`)}
                  className={inputClass}
                >
                  {years.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              )}
              <button
                type="button"
                aria-label={`Próximo ${STEP_LABEL[mode].toLowerCase()}`}
                onClick={() => setDate(shiftDate(mode, date, 1))}
                className={stepClass}
              >
                <span className="material-symbols-outlined" aria-hidden="true">chevron_right</span>
              </button>
              <button
                type="button"
                onClick={() => setDate(today)}
                className="px-2 py-1.5 font-body text-label-md text-light-primary hover:underline"
              >
                {CURRENT_LABEL[mode]}
              </button>
            </div>
          )}
        </div>
        {mode === 'custom' && (
          <PeriodFilter idPrefix="leads-recebidos" label="Período livre" period={custom} onApply={setCustom} />
        )}
      </section>

      <section aria-label="Total geral" className={panelClass}>
        <div>
          <h2 className="font-headline text-title-lg text-light-on-surface">Total geral · {title}</h2>
          <p className="font-headline text-display-lg tabular-nums text-light-primary">
            {formatInteger(total)} {total === 1 ? 'lead' : 'leads'}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Conta pela data do cadastro no formulário. Se a planilha não traz essa data, vale o dia da importação. Leads
            excluídos do CRM não entram.
          </p>
        </div>
        {buckets.length > 0 && (
          <div className="overflow-x-auto">
            <ul aria-label="Evolução no período" className="flex items-end gap-1 min-w-max sm:min-w-0">
              {buckets.map((bucket) => (
                <li key={bucket.range.from} className="flex-1 min-w-6">
                  <button
                    type="button"
                    title={`${bucket.title}: ${formatInteger(bucket.count)}`}
                    aria-label={`${bucket.title}: ${formatInteger(bucket.count)} leads. Ver detalhes`}
                    onClick={() => openBucket(bucket.range)}
                    className="w-full flex flex-col items-center gap-1 rounded-sm hover:bg-light-surface-container-low"
                  >
                    <span className="font-mono text-mono-sm tabular-nums text-light-on-surface">
                      {bucket.count > 0 ? formatInteger(bucket.count) : ''}
                    </span>
                    <span className="w-full h-28 flex items-end" aria-hidden="true">
                      <span
                        className="w-full rounded-t-sm bg-light-primary"
                        style={{ height: `${(bucket.count / highest) * 100}%` }}
                      />
                    </span>
                    <span className="font-body text-label-sm text-light-on-surface-variant">{bucket.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-label="Leads por planilha" className={panelClass}>
        <h2 className="font-headline text-title-lg text-light-on-surface">Por planilha · {title}</h2>
        <div className="overflow-x-auto">
          <table className="w-full font-body text-body-md text-light-on-surface">
            <thead>
              <tr className="text-left text-label-md text-light-on-surface-variant border-b border-light-outline-variant/40">
                <th scope="col" className="py-2 pr-3">Planilha</th>
                <th scope="col" className="py-2 px-3 text-right">Leads</th>
                <th scope="col" className="py-2 pl-3 text-right">% do total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-light-outline-variant/20">
                  <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                    <span className="block">{row.title}</span>
                    <span className="block text-body-sm text-light-on-surface-variant break-all">{row.detail}</span>
                  </th>
                  <td className="py-2.5 px-3 text-right font-semibold tabular-nums">{formatInteger(row.count)}</td>
                  <td className="py-2.5 pl-3 text-right tabular-nums">{formatRate(row.percent)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <th scope="row" className="py-2.5 pr-3 text-left">Total geral</th>
                <td className="py-2.5 px-3 text-right tabular-nums">{formatInteger(total)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </>
  )
}

function DashboardLeadsReceivedPage() {
  if (!seesAllTeams()) return <Navigate to="/dashboard/visao-geral" replace />
  return <LeadsReceivedContent />
}

export default DashboardLeadsReceivedPage
