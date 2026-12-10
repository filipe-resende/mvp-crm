import { useEffect, useRef, useState } from 'react'
import { ApiError } from '@/services/api'
import { OFFER_TIMEOUT_MS } from '@/services/new-leads.service'
import type { Lead } from '@/types/pipeline'
import { buildWhatsAppUrl } from '@/utils/format'
import { toTelHref } from '@/utils/phone'

interface NewLeadAlertProps {
  lead: Lead
  /** Quantas outras ofertas esperam depois desta. */
  queued: number
  /** "Iniciar atendimento": o lead passa a ser do corretor e vai para Tentativa de Contato. */
  onStart: (lead: Lead) => Promise<void>
  /** "Passar para o próximo": recusa a oferta. */
  onDecline: (lead: Lead) => Promise<void>
  /** O prazo da oferta acabou na tela (a roleta já passou o lead adiante). */
  onExpire: (lead: Lead) => void
  /** "Ocultar": recolhe o alerta num aviso pequeno no canto (a oferta continua valendo até o prazo). */
  onMinimize: () => void
}

const PURPOSE_LABELS: Record<string, string> = { moradia: 'para morar', investimento: 'para investir' }

function formatClock(date: Date): string {
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

/** Data e hora curtas do prazo de agendamento ("15/12 às 14:30"). */
function formatDeadline(date: Date): string {
  const day = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  return `${day} às ${formatClock(date)}`
}

/** Prazo do lead encaminhado ao corretor: 6 dias corridos para agendar; sem agendamento, volta para a fila. */
const FORWARD_TIMEOUT_MS = 6 * 24 * 60 * 60 * 1000

function formatRemaining(ms: number): string {
  if (ms <= 0) return 'prazo encerrado'
  // Oferta da roleta (1 min): contagem em segundos.
  if (ms < 2 * 60_000) return `faltam ${Math.ceil(ms / 1000)} s`
  const totalMinutes = Math.ceil(ms / 60_000)
  const days = Math.floor(totalMinutes / (24 * 60))
  const hours = Math.floor(totalMinutes / 60) % 24
  const minutes = totalMinutes % 60
  if (days > 0) return `faltam ${days} d ${hours} h`
  if (hours > 0) return `faltam ${hours} h ${String(minutes).padStart(2, '0')} min`
  return minutes === 1 ? 'falta 1 min' : `faltam ${minutes} min`
}

/** Hora atual, atualizada a cada segundo (a oferta conta em segundos). */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

/**
 * Oferta de lead da roleta para o corretor. O lead só passa a ser dele quando ele inicia o atendimento; o destaque é o
 * prazo de 1 min da oferta (a barra vermelha esvazia). Ligar ou chamar no WhatsApp também inicia o atendimento.
 * "Passar para o próximo" recusa. Esc, o fundo ou o botão do canto ocultam sem perder a oferta.
 */
function NewLeadAlert({ lead, queued, onStart, onDecline, onExpire, onMinimize }: NewLeadAlertProps) {
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const startRef = useRef<HTMLButtonElement>(null)
  const now = useNow()

  // Oferta da roleta (1 min, pode passar adiante) ou lead encaminhado à mão (já é do corretor; 6 dias para agendar).
  const isOffer = Boolean(lead.offeredToBrokerId)
  const timeout = isOffer ? OFFER_TIMEOUT_MS : FORWARD_TIMEOUT_MS
  const receivedAt = new Date((isOffer ? lead.offeredAt : lead.assignedAt) ?? lead.createdAt)
  const deadline = new Date(receivedAt.getTime() + timeout)
  const remaining = deadline.getTime() - now
  const remainingShare = Math.min(1, Math.max(0, remaining / timeout))
  const isExpired = remaining <= 0
  const context = [lead.region, lead.purpose ? PURPOSE_LABELS[lead.purpose] : null].filter(Boolean).join(', ')

  // Foco na ação principal ao abrir; Esc oculta o alerta (a oferta continua).
  useEffect(() => {
    startRef.current?.focus({ preventScroll: true })
  }, [lead.id])
  // Prazo encerrado na tela: alguns segundos com o aviso e o alerta sai (a roleta oferece ao próximo).
  useEffect(() => {
    if (!isExpired || isBusy) return
    const timer = window.setTimeout(() => onExpire(lead), 4_000)
    return () => window.clearTimeout(timer)
  }, [isExpired, isBusy, lead, onExpire])
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onMinimize()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onMinimize])

  async function run(action: (lead: Lead) => Promise<void>, fallback: string) {
    setIsBusy(true)
    setError(null)
    try {
      await action(lead)
    } catch (caught) {
      setError(caught instanceof ApiError && caught.detail ? caught.detail : fallback)
      setIsBusy(false)
    }
  }

  const handleStart = () => run(onStart, 'O atendimento não foi iniciado. Confira a conexão e tente de novo.')

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6">
      <div aria-hidden="true" className="absolute inset-0 bg-ink/45" onClick={onMinimize} />
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="novo-lead-nome"
        aria-describedby="novo-lead-prazo"
        className="relative w-full max-w-md rounded-xl bg-light-surface-container-lowest shadow-2xl overflow-hidden motion-safe:animate-[lead-alert-in_260ms_cubic-bezier(0.2,0.8,0.2,1)]"
      >
        <div className="bg-ink text-white px-6 pt-5 pb-6">
          <div className="flex items-start justify-between gap-4">
            <p className="font-body text-body-sm text-white/70">
              {isOffer ? 'Lead oferecido a você' : 'Lead encaminhado para você'}
              {queued > 0 && <span className="text-white/50">, mais {queued} na fila</span>}
            </p>
            <button
              type="button"
              onClick={onMinimize}
              title="Ocultar (fica no canto da tela)"
              aria-label="Ocultar alerta de lead novo"
              className="-mr-2 -mt-1.5 w-9 h-9 rounded-md inline-flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                close_fullscreen
              </span>
            </button>
          </div>

          <h1
            id="novo-lead-nome"
            className="mt-1 font-display text-[2.125rem] leading-[1.05] font-bold [font-stretch:78%] break-words"
          >
            {lead.name}
          </h1>
          <p className="mt-2 font-body text-title-lg font-semibold tabular-nums tracking-wide text-white/90">
            {lead.primaryPhone}
          </p>
          {context && <p className="mt-1 font-body text-body-sm text-white/60 first-letter:uppercase">{context}</p>}

          <div className="mt-5" id="novo-lead-prazo">
            <div className="flex items-baseline justify-between gap-3 font-body text-body-sm">
              <span className="text-white">
                {isOffer ? 'Inicie em até 1 minuto' : `Agende até ${formatDeadline(deadline)}`}
              </span>
              <span className={remaining <= timeout / 3 ? 'text-accent font-semibold' : 'text-white/70'}>
                {formatRemaining(remaining)}
              </span>
            </div>
            <div
              className="mt-2 h-1.5 rounded-full bg-white/15 overflow-hidden"
              role="progressbar"
              aria-label={isOffer ? 'Tempo restante da oferta de 1 minuto' : 'Tempo restante do prazo de 6 dias para agendar'}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(remainingShare * 100)}
            >
              <div
                className="h-full rounded-full bg-accent origin-left motion-safe:transition-transform motion-safe:duration-700"
                style={{ transform: `scaleX(${remainingShare})` }}
              />
            </div>
            <p className="mt-2 font-body text-body-sm text-white/55">
              {!isOffer
                ? 'Sem agendamento até lá, o lead volta para a fila.'
                : isExpired
                  ? 'O prazo acabou: o lead passou para o próximo corretor.'
                  : 'Sem iniciar até lá, o lead passa para o próximo corretor.'}
            </p>
          </div>
        </div>

        <div className="px-6 py-5 flex flex-col gap-3">
          <button
            ref={startRef}
            type="button"
            disabled={isBusy || isExpired}
            onClick={() => void handleStart()}
            className="h-12 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg font-semibold hover:bg-light-primary-container transition-colors disabled:opacity-60"
          >
            {isBusy ? 'Iniciando atendimento...' : 'Iniciar atendimento'}
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={toTelHref(lead.primaryPhone)}
              aria-disabled={isExpired}
              onClick={(event) => (isExpired ? event.preventDefault() : void handleStart())}
              className="inline-flex items-center justify-center gap-2 h-11 rounded-md border border-light-outline-variant text-light-primary font-body text-label-lg font-semibold hover:bg-light-surface-container-low transition-colors aria-disabled:opacity-50 aria-disabled:pointer-events-none"
            >
              <span className="material-symbols-outlined text-title-md icon-filled" aria-hidden="true">
                call
              </span>
              Ligar
            </a>
            <a
              href={buildWhatsAppUrl(lead.primaryPhone)}
              target="_blank"
              rel="noreferrer"
              aria-disabled={isExpired}
              onClick={(event) => (isExpired ? event.preventDefault() : void handleStart())}
              className="inline-flex items-center justify-center gap-2 h-11 rounded-md bg-success text-on-success font-body text-label-lg font-semibold hover:opacity-90 transition-opacity aria-disabled:opacity-50 aria-disabled:pointer-events-none"
            >
              <span className="material-symbols-outlined text-title-md icon-filled" aria-hidden="true">
                chat
              </span>
              WhatsApp
            </a>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            O lead passa a ser seu e vai para Tentativa de Contato. Ligar ou chamar no WhatsApp também inicia o
            atendimento.
          </p>

          {error && (
            <p role="alert" className="font-body text-body-sm text-light-error">
              {error}
            </p>
          )}

          {isOffer && (
            <div className="flex justify-end pt-3 border-t border-light-outline-variant/60">
              <button
                type="button"
                disabled={isBusy || isExpired}
                onClick={() => void run(onDecline, 'A oferta não foi recusada. Tente de novo.')}
                className="font-body text-label-md text-light-on-surface-variant hover:text-light-on-surface disabled:opacity-60"
              >
                Passar para o próximo corretor
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

export default NewLeadAlert
