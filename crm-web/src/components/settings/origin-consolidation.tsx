import { useMemo, useState } from 'react'
import { mergeOrigins, type OriginMappingData } from '../../services/origin.service'
import { buildOriginRows, isPendingRow, summarizeRows } from '../../utils/origin-merge'
import { cardClass } from './settings-styles'
import StatusMessage, { type StatusFeedback } from './status-message'

const SITE_ORIGIN_ID = 'site-forja'

const selectBaseClass =
  'w-full max-w-xs px-2.5 py-1.5 rounded-md bg-light-surface-container-lowest text-light-on-surface font-body text-body-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60'

interface OriginConsolidationProps {
  data: OriginMappingData
  onReload: () => void
  onMerged: (feedback: StatusFeedback) => void
}

function OriginConsolidation({ data, onReload, onMerged }: OriginConsolidationProps) {
  const [targets, setTargets] = useState<Record<string, string>>({})
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null)

  const rows = useMemo(
    () =>
      buildOriginRows(data.variants, data.origins).map((row) => ({
        ...row,
        targetOriginId: targets[row.key] ?? row.targetOriginId,
      })),
    [data, targets],
  )
  const summary = summarizeRows(rows)
  const originNames = useMemo(() => new Map(data.origins.map((origin) => [origin.id, origin.name])), [data.origins])
  const siteName = originNames.get(SITE_ORIGIN_ID)
  const isMerging = progress !== null

  async function handleMerge() {
    const pending = rows.filter(isPendingRow)
    if (pending.length === 0) return
    const confirmed = window.confirm(
      `Unificar ${summary.pendingLeads} lead(s) de ${pending.length} origem(ns)? A origem anterior será registrada nas observações de cada lead.`,
    )
    if (!confirmed) return

    setFeedback(null)
    setProgress({ done: 0, total: 1 })
    try {
      await mergeOrigins(data.origins, pending, (done, total) => setProgress({ done, total }))
      onMerged({ tone: 'success', text: `${summary.pendingLeads} lead(s) unificado(s) com sucesso.` })
    } catch {
      setFeedback({
        tone: 'error',
        text: 'A unificação foi interrompida. Recarregue os dados para ver o que já foi aplicado e tente novamente.',
      })
      setProgress(null)
    }
  }

  const percent = progress ? Math.round((progress.done / progress.total) * 100) : 0

  return (
    <>
      <section className={`${cardClass} flex flex-col gap-5`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-headline text-headline-md text-light-on-surface">Unificação de Origens do Lead</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm">
                Exclusivo Gerente
              </span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-3xl text-pretty">
              Consolide variações legadas (ex: &quot;Meta Ads&quot; vs &quot;Meta ADS&quot;, &quot;site&quot; vs
              &quot;Site Forja&quot;) sem alterar corretor, estágio, status nem anotações.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onReload}
              disabled={isMerging}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-container-low font-body text-label-md shadow-sm transition-colors disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">refresh</span>
              <span>Recarregar</span>
            </button>
            <button
              type="button"
              title="Em breve"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary hover:opacity-90 font-body text-label-md shadow-sm transition-opacity"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">tune</span>
              <span>Gerenciar Origens Oficiais ({data.origins.length})</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          <div className="p-4 rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/50 flex flex-col justify-between gap-1.5">
            <span className="font-body text-label-md text-light-on-surface-variant">Origens Atuais Encontradas</span>
            <span className="font-headline text-display-lg text-light-on-surface tabular-nums">{summary.currentOrigins}</span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Em um universo de {summary.totalLeads} leads no banco
            </span>
          </div>

          <div className="p-4 rounded-md bg-warning-container/40 border border-warning/40 flex flex-col justify-between gap-1.5">
            <span className="font-body text-label-md text-on-warning-container">Leads para Consolidar</span>
            <span className="font-headline text-display-lg text-on-warning-container tabular-nums">{summary.pendingLeads}</span>
            <span className="font-body text-body-sm text-on-warning-container">
              Distribuídos em {summary.pendingRows} origem(ns) com alteração pendente
            </span>
          </div>

          <div className="p-4 rounded-md bg-success-container/35 border border-success/30 flex flex-col justify-between gap-1.5">
            <span className="font-body text-label-md text-on-success-container">Origens Oficiais de Destino</span>
            <span className="font-headline text-display-lg text-on-success-container tabular-nums">{data.origins.length}</span>
            <span className="font-body text-body-sm text-on-success-container">
              Inclui Site Forja (origem própria) e Meta ADS
            </span>
          </div>
        </div>

        <div className="p-4 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/50 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">info</span>
            <span className="font-body text-title-md text-light-on-surface">Como funciona a consolidação visual de origens:</span>
          </div>
          <ul className="list-disc list-inside space-y-1 font-body text-body-sm text-light-on-surface-variant">
            <li>
              O valor antigo é preservado automaticamente nas observações do lead no formato{' '}
              <span className="font-mono text-light-on-surface">Origem anterior: X</span>.
            </li>
            <li>
              Nenhum outro dado é alterado: corretor atribuído, estágio no funil, status, anotações e histórico
              permanecem 100% intactos.
            </li>
            <li>
              A execução ocorre em lotes pequenos via API do app, com barra de progresso em tempo real, sem
              necessidade de migrations ou paradas do sistema.
            </li>
          </ul>
        </div>
      </section>

      <section className={`${cardClass} flex flex-col gap-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="font-headline text-headline-md text-light-on-surface">Mapeamento de Agrupamento das Origens</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Escolha para qual origem oficial cada variante atual deve ser convertida. Linhas em destaque laranja
              possuem consolidação pendente.
            </p>
          </div>
          <button
            type="button"
            onClick={handleMerge}
            disabled={isMerging || summary.pendingRows === 0}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-accent text-light-on-surface font-body text-label-lg font-semibold shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className={`material-symbols-outlined text-body-md ${isMerging ? 'animate-spin' : ''}`} aria-hidden="true">
              {isMerging ? 'progress_activity' : 'merge'}
            </span>
            <span>{isMerging ? `Unificando... ${percent}%` : `Unificar Agora (${summary.pendingLeads} leads)`}</span>
          </button>
        </div>

        {progress && (
          <div
            role="progressbar"
            aria-label="Progresso da unificação"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-2 rounded-full bg-light-surface-container-high overflow-hidden"
          >
            <div className="h-full bg-accent transition-[width] duration-150 ease-out" style={{ width: `${percent}%` }} />
          </div>
        )}

        <StatusMessage feedback={feedback} />

        <div className="overflow-x-auto rounded-md border border-light-outline-variant/50 bg-light-surface-container-lowest/60">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant/50 bg-light-surface-container-low/80 text-light-on-surface-variant font-body text-label-md">
                <th className="py-2.5 px-3 font-semibold">Origem Atual Encontrada</th>
                <th className="py-2.5 px-3 font-semibold">Volume de Leads</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold">Agrupar Como (Origem Oficial)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/40 font-body text-body-sm">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 px-3 text-center text-light-on-surface-variant">
                    Nenhuma origem com leads encontrada.
                  </td>
                </tr>
              )}
              {rows.map((row) => {
                const pending = isPendingRow(row)
                const becomesSite = pending && row.targetOriginId === SITE_ORIGIN_ID && siteName
                return (
                  <tr key={row.key} className={pending ? 'bg-warning-container/25' : ''}>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-light-on-surface">{row.name}</span>
                        {becomesSite && (
                          <span className="px-2 py-0.5 rounded-full bg-light-surface-variant text-light-primary text-label-sm">
                            Vira {siteName}
                          </span>
                        )}
                      </div>
                    </td>
                    <td
                      className={`py-2.5 px-3 tabular-nums ${pending ? 'text-light-on-surface' : 'text-light-on-surface-variant'}`}
                    >
                      {row.leadCount} leads
                    </td>
                    <td className="py-2.5 px-3">
                      {pending ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container text-label-sm whitespace-nowrap">
                          Será unificado
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-label-sm whitespace-nowrap">
                          Já Oficial
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        aria-label={`Origem oficial para ${row.name}`}
                        value={row.targetOriginId}
                        disabled={isMerging}
                        onChange={(event) =>
                          setTargets((current) => ({ ...current, [row.key]: event.target.value }))
                        }
                        className={`${selectBaseClass} border ${pending ? 'border-warning/50' : 'border-light-outline-variant/60'}`}
                      >
                        {data.origins.map((origin) => (
                          <option key={origin.id} value={origin.id}>
                            {origin.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

export default OriginConsolidation
