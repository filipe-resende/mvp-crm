import { useEffect, useState } from 'react'
import {
  fetchLeadBrokerHistory,
  type LeadBrokerPassage,
  type LeadPassageOutcome,
} from '@/services/lead.service'
import { formatDateTime } from '@/utils/format'
import { brokerDisplayName } from '@/utils/proposal'

// "Passagem pelos corretores" na ficha do lead (Lead Completo): a quem a roleta ofereceu, quem aceitou, até onde cada
// corretor levou o lead e se ele voltou para a fila. Só gerente e gerente regional veem (a API também só responde a eles).

const OUTCOMES: Record<LeadPassageOutcome, { label: string; className: string; dot: string }> = {
  aguardando: {
    label: 'Oferta aberta agora',
    className: 'bg-warning-container text-on-warning-container',
    dot: 'bg-warning',
  },
  aceitou: { label: 'Aceitou', className: 'bg-success-container text-on-success-container', dot: 'bg-success' },
  'nao-aceitou': {
    label: 'Não aceitou (recusou ou deixou vencer)',
    className: 'bg-light-surface-container text-light-on-surface-variant',
    dot: 'bg-light-outline',
  },
  atual: { label: 'Está com o lead agora', className: 'bg-light-primary text-light-on-primary', dot: 'bg-light-primary' },
  'voltou-fila': {
    label: 'Voltou para a fila',
    className: 'bg-light-error-container text-light-on-error-container',
    dot: 'bg-light-error',
  },
  'passou-adiante': {
    label: 'Passou para outro corretor',
    className: 'bg-light-surface-variant text-light-primary',
    dot: 'bg-light-primary-container',
  },
}

function period(passage: LeadBrokerPassage): string {
  const start = formatDateTime(passage.startedAt)
  return passage.endedAt ? `${start} até ${formatDateTime(passage.endedAt)}` : `desde ${start}`
}

/** Autor da alteração: sem usuário, foi o sistema (roleta, prazo vencido, importação). */
function author(name: string | null): string {
  return name ? brokerDisplayName(name) : 'Sistema'
}

interface LeadBrokerHistoryProps {
  leadId: string
  /** Nome das etapas (para "chegou a: Visita Agendada"). */
  stageNames: Map<string, string>
}

function LeadBrokerHistory({ leadId, stageNames }: LeadBrokerHistoryProps) {
  const [passages, setPassages] = useState<LeadBrokerPassage[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let isCancelled = false
    fetchLeadBrokerHistory(leadId)
      .then((loaded) => {
        if (isCancelled) return
        setPassages(loaded)
        setLoadError(false)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [leadId, reloadKey])

  const brokers = new Set(passages?.map((passage) => passage.brokerId) ?? [])
  const returns = passages?.filter((passage) => passage.outcome === 'voltou-fila').length ?? 0

  return (
    <section aria-labelledby={`historico-${leadId}`} className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h3 id={`historico-${leadId}`} className="font-headline text-title-md text-light-on-surface">
          Passagem pelos corretores
        </h3>
        {passages && passages.length > 0 && (
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {brokers.size === 1 ? '1 corretor' : `${brokers.size} corretores`}
            {returns > 0 && `, voltou para a fila ${returns === 1 ? '1 vez' : `${returns} vezes`}`}
          </p>
        )}
      </div>

      {loadError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md bg-light-error-container text-light-on-error-container">
          <span className="font-body text-body-sm">Não foi possível carregar o histórico de corretores.</span>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="px-2.5 py-1 rounded-md bg-light-error text-light-on-error font-body text-label-md hover:opacity-90"
          >
            Tentar novamente
          </button>
        </div>
      ) : passages === null ? (
        <div className="h-16 rounded-md skeleton" role="status" aria-label="Carregando o histórico de corretores" />
      ) : passages.length === 0 ? (
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Ainda não passou por nenhum corretor.
        </p>
      ) : (
        <ol className="flex flex-col">
          {passages.map((passage, index) => {
            const outcome = OUTCOMES[passage.outcome]
            const isLast = index === passages.length - 1
            return (
              <li key={`${passage.brokerId}-${passage.startedAt}-${passage.kind}`} className="relative flex gap-3 pb-3 last:pb-0">
                {/* Linha do tempo: ponto com a cor do resultado e o fio até a próxima passagem. */}
                <span aria-hidden="true" className="relative flex w-3 shrink-0 justify-center">
                  <span className={`mt-1.5 h-3 w-3 rounded-full ring-2 ring-light-surface-container-lowest ${outcome.dot}`} />
                  {!isLast && <span className="absolute top-5 bottom-0 w-px bg-light-outline-variant" />}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-body text-body-md font-semibold text-light-on-surface">
                      {brokerDisplayName(passage.brokerName)}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {passage.kind === 'oferta' ? 'oferta da roleta' : 'atendimento'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full font-body text-label-sm ${outcome.className}`}>
                      {outcome.label}
                    </span>
                  </div>
                  <p className="font-mono text-body-sm text-light-on-surface-variant">{period(passage)}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {passage.kind === 'oferta' ? 'Ofertado por' : 'Entregue por'}{' '}
                    <span className="font-medium text-light-on-surface">{author(passage.startedBy)}</span>
                    {passage.endedAt && (
                      <>
                        ; encerrado por{' '}
                        <span className="font-medium text-light-on-surface">{author(passage.endedBy)}</span>
                      </>
                    )}
                  </p>
                  {passage.steps.length > 0 && (
                    <ul aria-label="Etapas com este corretor" className="flex flex-wrap gap-1.5 pt-0.5">
                      {passage.steps.map((step) => (
                        <li
                          key={`${step.stageId}-${step.at}`}
                          className="px-2 py-0.5 rounded-sm bg-light-surface-container text-light-on-surface font-body text-label-sm"
                        >
                          {stageNames.get(step.stageId) ?? step.stageId}
                          <span className="text-light-on-surface-variant">
                            {' '}
                            em {formatDateTime(step.at)} por {author(step.by)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

export default LeadBrokerHistory
