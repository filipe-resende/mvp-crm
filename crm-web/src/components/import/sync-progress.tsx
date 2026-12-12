import type { ImportLogEntry, ImportLogLevel, LeadImport } from '@/types/lead-import'

/** Acompanhamento do pedido: o servidor ainda não respondeu dentro do tempo de espera da tela. */
export type SyncWatchState = 'acompanhando' | 'tempo-esgotado'

type StepState = 'feito' | 'ativo' | 'pendente' | 'erro'

const LEVEL_STYLE: Record<ImportLogLevel, { label: string; className: string }> = {
  info: { label: 'INFO', className: 'text-dark-on-surface-variant' },
  sucesso: { label: 'OK', className: 'text-dark-success' },
  aviso: { label: 'AVISO', className: 'text-dark-warning' },
  erro: { label: 'ERRO', className: 'text-dark-error' },
}

/** Etapas do pedido, na ordem: enviado → na fila do servidor → lendo a planilha → resultado. */
function getSteps(request: LeadImport, watch: SyncWatchState): { label: string; state: StepState }[] {
  const { status } = request
  const done = status === 'concluido' || status === 'erro'
  return [
    { label: 'Pedido enviado', state: 'feito' },
    {
      label: 'Aguardando o servidor',
      state: status === 'pendente' ? (watch === 'tempo-esgotado' ? 'erro' : 'ativo') : 'feito',
    },
    {
      label: 'Lendo a planilha e criando os leads',
      state: status === 'processando' ? 'ativo' : done ? 'feito' : 'pendente',
    },
    {
      label: status === 'erro' ? 'Falhou' : 'Concluído',
      state: status === 'concluido' ? 'feito' : status === 'erro' ? 'erro' : 'pendente',
    },
  ]
}

const STEP_ICON: Record<StepState, { icon: string; className: string }> = {
  feito: { icon: 'check_circle', className: 'text-success' },
  ativo: { icon: 'progress_activity', className: 'text-light-primary animate-spin motion-reduce:animate-none' },
  pendente: { icon: 'radio_button_unchecked', className: 'text-light-outline' },
  erro: { icon: 'error', className: 'text-light-error' },
}

interface SyncProgressProps {
  request: LeadImport
  /** Pedido feito agora (mostra as etapas); false = registro da última sincronização, só o console. */
  isLive: boolean
  watch: SyncWatchState
}

/**
 * Andamento da sincronização da planilha (etapas com o carregamento) e o console com o registro do servidor: abas
 * lidas e puladas, colunas não encontradas, linhas com erro e os totais.
 */
function SyncProgress({ request, isLive, watch }: SyncProgressProps) {
  const isRunning = request.status === 'pendente' || request.status === 'processando'
  const log: ImportLogEntry[] = request.log ?? []

  return (
    <section aria-label="Andamento da sincronização" className="flex flex-col gap-3">
      {isLive && (
        <ol className="flex flex-wrap items-center gap-x-4 gap-y-2" aria-live="polite">
          {getSteps(request, watch).map((step) => (
            <li key={step.label} className="inline-flex items-center gap-1.5 font-body text-body-sm text-light-on-surface">
              <span className={`material-symbols-outlined text-title-md ${STEP_ICON[step.state].className}`} aria-hidden="true">
                {STEP_ICON[step.state].icon}
              </span>
              <span className={step.state === 'pendente' ? 'text-light-on-surface-variant' : ''}>{step.label}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="rounded-lg bg-dark-surface border border-dark-outline-variant overflow-hidden">
        <div className="px-3.5 py-2 border-b border-dark-outline-variant flex items-center justify-between gap-2">
          <span className="font-mono text-label-sm text-dark-on-surface-variant">
            {isLive ? 'Console da sincronização' : 'Registro da última sincronização manual'}
          </span>
          {request.summary && !isRunning && (
            <span className="font-mono text-label-sm text-dark-on-surface tabular-nums">
              {request.summary.created} novo(s) · {request.summary.duplicated} existente(s) · {request.summary.invalid} erro(s)
            </span>
          )}
        </div>
        <div className="max-h-64 overflow-y-auto px-3.5 py-2.5 font-mono text-mono-sm leading-relaxed" role="log">
          {log.map((entry, index) => (
            <p key={index} className={`whitespace-pre-wrap break-words ${LEVEL_STYLE[entry.level].className}`}>
              <span className="inline-block w-14 font-semibold">[{LEVEL_STYLE[entry.level].label}]</span>
              {entry.text}
            </p>
          ))}
          {isRunning && watch === 'acompanhando' && (
            <p className="text-dark-on-surface-variant">
              <span className="inline-block w-14 font-semibold">[...]</span>
              {request.status === 'pendente' ? 'Pedido na fila do servidor.' : 'Lendo a planilha no Google...'}
              <span className="ml-1 inline-block animate-pulse motion-reduce:animate-none" aria-hidden="true">▍</span>
            </p>
          )}
          {isRunning && watch === 'tempo-esgotado' && (
            <p className={LEVEL_STYLE.aviso.className}>
              <span className="inline-block w-14 font-semibold">[AVISO]</span>
              O servidor ainda não terminou. O resultado aparece aqui quando você abrir esta janela de novo.
            </p>
          )}
          {!isRunning && log.length === 0 && (
            <p className="text-dark-on-surface-variant">Sem registro detalhado para esta sincronização.</p>
          )}
        </div>
      </div>
    </section>
  )
}

export default SyncProgress
