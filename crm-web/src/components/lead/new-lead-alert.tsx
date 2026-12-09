import { useEffect, useState } from 'react'
import type { Lead } from '@/types/pipeline'
import { buildWhatsAppUrl, formatDateTime } from '@/utils/format'
import { playAlertSound } from '@/utils/alert-sound'
import { toPhoneDigits } from '@/utils/phone'

interface NewLeadAlertProps {
  lead: Lead
  /** Quantos outros leads novos esperam depois deste. */
  queued: number
  /** "Iniciar atendimento": move o lead para Tentativa de Contato. */
  onStart: (lead: Lead) => Promise<void>
  /** "Ver no Meu Pipeline": marca o aviso como visto e abre o pipeline. */
  onOpenPipeline: (lead: Lead) => void
  /** "Depois": marca o aviso como visto sem sair da tela atual. */
  onDismiss: (lead: Lead) => void
}

/**
 * Alerta de lead novo do corretor (roleta do dia ou encaminhamento), sobre qualquer tela. Visual do modelo
 * `corretores/alerta_de_retorno_ouro_esmeralda_fundo_branco_desfocado`: fundo branco desfocado e cartão escuro
 * dourado e esmeralda.
 */
function NewLeadAlert({ lead, queued, onStart, onOpenPipeline, onDismiss }: NewLeadAlertProps) {
  const [isStarting, setIsStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const receivedAt = lead.assignedAt ?? lead.createdAt

  // Aviso sonoro a cada lead novo mostrado.
  useEffect(() => {
    playAlertSound()
  }, [lead.id])

  async function handleStart() {
    setIsStarting(true)
    setError(null)
    try {
      await onStart(lead)
    } catch {
      setError('Não foi possível iniciar o atendimento. Tente novamente.')
      setIsStarting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
      <div aria-hidden="true" className="absolute inset-0 bg-light-surface-bright/75 backdrop-blur-2xl" />
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="novo-lead-titulo"
        className="relative w-full max-w-xl rounded-xl bg-dark-surface-container-low border border-accent/60 shadow-2xl overflow-hidden flex flex-col"
      >
        <header className="px-7 py-5 bg-dark-surface-container border-b border-dark-outline-variant/60 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-md bg-accent/15 border border-accent/50 text-dark-secondary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg icon-filled" aria-hidden="true">
                notifications_active
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <h1 id="novo-lead-titulo" className="font-headline text-headline-lg text-dark-on-surface">
                Novo Lead Recebido
              </h1>
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                Entre em contato em até 12 horas, ou o lead volta para a fila.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-on-success-container font-mono text-mono-sm font-bold uppercase tracking-wider shrink-0">
            <span className="material-symbols-outlined text-body-md icon-filled" aria-hidden="true">
              bolt
            </span>
            <span>Novo</span>
          </span>
        </header>

        <div className="p-7 flex flex-col gap-5">
          <div className="p-5 rounded-lg bg-dark-surface-container border border-dark-outline-variant/50 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-body text-label-sm uppercase tracking-wider text-dark-primary">Lead</span>
                <span className="font-headline text-headline-md text-dark-on-surface truncate">{lead.name}</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md icon-filled" aria-hidden="true">
                  person
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-dark-outline-variant/50">
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                  Telefone
                </span>
                <span className="font-mono text-body-md font-bold text-dark-on-surface tabular-nums">
                  {lead.primaryPhone}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-label-sm uppercase tracking-wider text-dark-secondary">
                  Recebido em:
                </span>
                <span className="font-mono text-body-md font-bold text-dark-secondary tabular-nums">
                  {formatDateTime(receivedAt)}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <a
              href={`tel:${toPhoneDigits(lead.primaryPhone)}`}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg font-semibold shadow-sm hover:bg-light-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-title-lg icon-filled" aria-hidden="true">
                call
              </span>
              <span>Ligar Agora</span>
            </a>
            <a
              href={buildWhatsAppUrl(lead.primaryPhone)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md bg-success text-on-success font-body text-label-lg font-semibold shadow-sm hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-title-lg icon-filled" aria-hidden="true">
                chat
              </span>
              <span>WhatsApp</span>
            </a>
          </div>

          <div className="flex flex-col gap-2.5 pt-1 border-t border-dark-outline-variant/40">
            {error && (
              <p role="alert" className="font-body text-body-sm text-light-error-container">
                {error}
              </p>
            )}
            <button
              type="button"
              disabled={isStarting}
              onClick={() => void handleStart()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md bg-accent text-light-on-surface font-body text-label-lg font-semibold shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-title-lg icon-filled" aria-hidden="true">
                check_circle
              </span>
              <span>{isStarting ? 'Iniciando...' : 'Iniciar Atendimento'}</span>
            </button>
            <button
              type="button"
              disabled={isStarting}
              onClick={() => onOpenPipeline(lead)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-body text-label-lg hover:bg-dark-surface-container transition-colors disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-title-lg text-dark-on-surface-variant icon-filled" aria-hidden="true">
                visibility
              </span>
              <span>Ver no Meu Pipeline</span>
            </button>
            <button
              type="button"
              disabled={isStarting}
              onClick={() => onDismiss(lead)}
              className="self-center px-3 py-1 font-body text-label-md text-dark-on-surface-variant hover:text-dark-on-surface disabled:opacity-60"
            >
              {queued > 0 ? `Depois (mais ${queued} ${queued === 1 ? 'lead novo' : 'leads novos'})` : 'Depois'}
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

export default NewLeadAlert
