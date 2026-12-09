import { useEffect, useState } from 'react'
import { fetchPendingReturns, updateAppointmentStatus } from '@/services/agenda.service'
import type { Appointment } from '@/types/agenda'
import { formatAppointmentDateTime } from '@/utils/agenda'
import { buildWhatsAppUrl } from '@/utils/format'
import { toPhoneDigits } from '@/utils/phone'

export const PENDING_RETURNS_ID = 'popover-retornos-pendentes'

const contactLinkClass =
  'w-9 h-9 rounded-lg bg-success-container/60 border border-success/35 text-on-success-container hover:bg-success-container inline-flex items-center justify-center transition-colors'

interface PendingReturnsPopoverProps {
  onClose: () => void
  /** Avisa quantos retornos continuam em aberto (contador do ícone de calendário no menu). */
  onRemainingChange?: (count: number) => void
}

/**
 * "Retornos Pendentes (Agenda Rápida)": lista os agendamentos do tipo retorno ainda em aberto.
 * Modelo: pages_models/corretores/retornos_pendentes_agenda_r_pida_jpaiva_imob_corretor.
 */
function PendingReturnsPopover({ onClose, onRemainingChange }: PendingReturnsPopoverProps) {
  const [returns, setReturns] = useState<Appointment[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set())
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    let isCancelled = false
    fetchPendingReturns()
      .then((loaded) => {
        if (isCancelled) return
        setReturns(loaded)
        setLoadError(false)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [reloadKey])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  async function complete(item: Appointment) {
    setBusyId(item.id)
    setActionError(null)
    try {
      await updateAppointmentStatus(item.id, 'realizada')
      setDoneIds((current) => new Set(current).add(item.id))
    } catch {
      setActionError(`Não foi possível concluir o retorno de ${item.leadName}. Tente novamente.`)
    } finally {
      setBusyId(null)
    }
  }

  const remaining = (returns ?? []).filter((item) => !doneIds.has(item.id)).length

  useEffect(() => {
    if (returns) onRemainingChange?.(remaining)
  }, [returns, remaining, onRemainingChange])

  return (
    <>
      {/* Véu leve sobre a área de trabalho; clicar nele fecha o painel. */}
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 lg:left-64 bg-light-on-background/10 z-40" />

      <section
        id={PENDING_RETURNS_ID}
        role="dialog"
        aria-modal="false"
        aria-labelledby="retornos-pendentes-title"
        className="fixed z-50 top-16 inset-x-4 lg:inset-x-auto lg:top-4 lg:left-[17rem] lg:w-[400px] max-h-[calc(100vh-5rem)] lg:max-h-[calc(100vh-2rem)] rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-2xl flex flex-col overflow-hidden"
      >
        <header className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-light-outline-variant/50 bg-light-surface-container-lowest">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-title-lg text-light-primary shrink-0" aria-hidden="true">
              calendar_today
            </span>
            <h2 id="retornos-pendentes-title" className="font-headline text-title-lg font-bold text-light-on-surface truncate">
              Retornos Pendentes
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {returns && (
              <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant/60 text-light-primary font-body text-label-md font-semibold tabular-nums">
                {remaining} {remaining === 1 ? 'retorno' : 'retornos'}
              </span>
            )}
            <button
              type="button"
              aria-label="Fechar retornos pendentes"
              onClick={onClose}
              className="w-8 h-8 rounded-md text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface inline-flex items-center justify-center transition-colors"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </button>
          </div>
        </header>

        <div className="p-3 bg-light-surface-container-low/50 flex flex-col gap-2.5 overflow-y-auto">
          {loadError ? (
            <div role="alert" className="flex flex-col items-center gap-2 py-8 text-center">
              <span className="font-body text-body-sm text-light-error">Não foi possível carregar os retornos.</span>
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-md hover:opacity-90"
              >
                Tentar novamente
              </button>
            </div>
          ) : !returns ? (
            <p className="py-8 text-center font-body text-body-sm text-light-on-surface-variant">Carregando retornos...</p>
          ) : returns.length === 0 ? (
            <p className="py-8 text-center font-body text-body-sm text-light-on-surface-variant">
              Nenhum retorno pendente.
            </p>
          ) : (
            returns.map((item) => {
              const isDone = doneIds.has(item.id)
              return (
                <article
                  key={item.id}
                  className={`rounded-xl border border-light-outline-variant/60 p-3.5 shadow-sm flex flex-col gap-3 ${
                    isDone ? 'opacity-50 bg-success-container/20' : 'bg-light-surface-container-lowest'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <h3 className="font-body text-title-md font-semibold text-light-on-surface truncate">
                        {item.leadName}
                      </h3>
                      <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                        {item.leadPhone}
                      </span>
                    </div>
                    <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-md bg-light-primary-container/25 border border-light-primary/30 text-light-primary font-mono text-label-sm font-medium tabular-nums whitespace-nowrap">
                      {formatAppointmentDateTime(item)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <a
                        href={`tel:${toPhoneDigits(item.leadPhone)}`}
                        aria-label={`Ligar para ${item.leadName}`}
                        className={contactLinkClass}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">call</span>
                      </a>
                      <a
                        href={buildWhatsAppUrl(item.leadPhone)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Enviar mensagem para ${item.leadName}`}
                        className={contactLinkClass}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          chat_bubble_outline
                        </span>
                      </a>
                    </div>
                    <button
                      type="button"
                      disabled={isDone || busyId === item.id}
                      onClick={() => void complete(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant/70 hover:bg-success-container/40 hover:border-success/40 text-light-on-surface font-body text-label-md font-semibold transition-colors disabled:cursor-not-allowed disabled:hover:bg-light-surface-container-lowest"
                    >
                      <span className="material-symbols-outlined text-title-md text-on-success-container" aria-hidden="true">
                        {isDone ? 'task_alt' : 'check_circle'}
                      </span>
                      <span>{isDone ? 'Concluído' : busyId === item.id ? 'Concluindo...' : 'Concluir'}</span>
                    </button>
                  </div>
                </article>
              )
            })
          )}
          {actionError && (
            <p role="alert" className="px-1 font-body text-body-sm text-light-error">
              {actionError}
            </p>
          )}
        </div>
      </section>
    </>
  )
}

export default PendingReturnsPopover
