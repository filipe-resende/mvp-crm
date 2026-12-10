import { useCallback, useEffect, useRef, useState } from 'react'
import {
  declineLeadOffer,
  fetchMyLeadOffers,
  NEW_LEADS_POLL_MS,
  startLeadAttendance,
} from '@/services/new-leads.service'
import type { Lead } from '@/types/pipeline'
import { playAlertSound } from '@/utils/alert-sound'
import NewLeadAlert from './new-lead-alert'

import { LEADS_CHANGED_EVENT } from '@/services/new-leads.service'

export { LEADS_CHANGED_EVENT }

/** Intervalo entre um alerta e o próximo: o corretor trabalha um lead antes de ver o seguinte. */
const ALERT_GAP_MS = 45_000

/** Alerta oculto pelo corretor (vale até fechar a aba): novos leads só atualizam o aviso do canto. */
const MINIMIZED_KEY = 'mvp-crm:new-lead-alert-minimized'

function readMinimized(): boolean {
  try {
    return sessionStorage.getItem(MINIMIZED_KEY) === '1'
  } catch {
    return false
  }
}

function plural(count: number) {
  return count === 1 ? '1 lead novo' : `${count} leads novos`
}

/**
 * Checa a cada 30 s as ofertas da roleta para o corretor e mostra uma por vez. O lead só passa a ser dele quando ele
 * inicia o atendimento (1 min de prazo; depois a oferta vai para o próximo corretor). Cada lead novo abre o alerta na
 * tela; o corretor pode ocultá-lo (fica um aviso pequeno no canto, que não bloqueia a navegação) até chegar o próximo.
 * `brokerId` reinicia a checagem quando o usuário muda.
 */
function NewLeadWatcher({ brokerId }: { brokerId: string }) {
  const [queue, setQueue] = useState<Lead[]>([])
  /** Leads já postos na fila nesta tela (o som e o aviso de mudança tocam uma vez por lead). */
  const queuedIds = useRef(new Set<string>())
  /** Ofertas da última checagem: quando mudam (chegou, venceu, recusou), o pipeline recarrega. */
  const lastOfferKey = useRef<string | null>(null)
  const [isMinimized, setIsMinimized] = useState(readMinimized)
  /** Até quando o próximo alerta espera (ms desde a época); 0 = pode mostrar já. */
  const [pausedUntil, setPausedUntil] = useState(0)

  useEffect(() => {
    let isCancelled = false
    async function check() {
      try {
        // A API é a fonte: oferta vencida ou passada a outro corretor some do alerta.
        const offers = await fetchMyLeadOffers()
        if (isCancelled) return
        const offerKey = offers
          .map((lead) => `${lead.id}:${lead.offeredToBrokerId ?? ''}`)
          .sort()
          .join(',')
        if (lastOfferKey.current !== null && lastOfferKey.current !== offerKey) {
          window.dispatchEvent(new Event(LEADS_CHANGED_EVENT))
        }
        lastOfferKey.current = offerKey
        const fresh = offers.filter((lead) => !queuedIds.current.has(lead.id))
        fresh.forEach((lead) => queuedIds.current.add(lead.id))
        // Ofertas da roleta primeiro (vencem em 1 min); depois os encaminhados à mão.
        setQueue(
          [...offers].sort((a, b) => Number(Boolean(b.offeredToBrokerId)) - Number(Boolean(a.offeredToBrokerId))),
        )
        if (fresh.length === 0) return
        // Lead novo: o alerta abre na tela mesmo que o corretor o tenha ocultado ou esteja no intervalo entre alertas.
        playAlertSound()
        setPausedUntil(0)
        setIsMinimized(false)
        try {
          sessionStorage.removeItem(MINIMIZED_KEY)
        } catch {
          // Sem sessionStorage: vale só nesta tela.
        }
      } catch {
        // Falha de rede: tenta de novo na próxima checagem.
      }
    }
    void check()
    const timer = window.setInterval(() => void check(), NEW_LEADS_POLL_MS)
    return () => {
      isCancelled = true
      window.clearInterval(timer)
    }
  }, [brokerId])

  // Fim do intervalo: libera o próximo alerta.
  useEffect(() => {
    if (pausedUntil === 0) return
    const timer = window.setTimeout(() => setPausedUntil(0), Math.max(0, pausedUntil - Date.now()))
    return () => window.clearTimeout(timer)
  }, [pausedUntil])

  const setMinimized = useCallback((value: boolean) => {
    setIsMinimized(value)
    try {
      if (value) sessionStorage.setItem(MINIMIZED_KEY, '1')
      else sessionStorage.removeItem(MINIMIZED_KEY)
    } catch {
      // Sem sessionStorage: o estado vale só nesta tela.
    }
  }, [])

  const dismiss = useCallback((lead: Lead) => {
    setQueue((current) => current.filter((item) => item.id !== lead.id))
    setPausedUntil(Date.now() + ALERT_GAP_MS)
  }, [])

  const minimize = useCallback(() => setMinimized(true), [setMinimized])

  const current = queue[0]
  if (!current) return null

  // Oculto ou no intervalo entre alertas: só o aviso do canto, sem bloquear a tela.
  if (isMinimized || pausedUntil > 0) {
    return (
      <button
        type="button"
        onClick={() => {
          setMinimized(false)
          setPausedUntil(0)
        }}
        className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2.5 pl-3 pr-4 py-2.5 rounded-full bg-ink text-white shadow-lg border border-white/10 hover:bg-light-primary transition-colors print:hidden"
        aria-label={`${plural(queue.length)} oferecidos a você. Abrir alerta`}
      >
        <span className="relative inline-flex">
          <span className="material-symbols-outlined text-title-md icon-filled" aria-hidden="true">
            notifications_active
          </span>
          <span className="absolute -top-1 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-accent font-mono text-[10px] leading-4 text-center">
            {queue.length}
          </span>
        </span>
        <span className="font-body text-label-lg">{plural(queue.length)}</span>
        <span className="font-body text-label-md text-white/70">Ver</span>
      </button>
    )
  }

  return (
    <NewLeadAlert
      key={current.id}
      lead={current}
      queued={queue.length - 1}
      onStart={async (lead) => {
        await startLeadAttendance(lead)
        dismiss(lead)
        window.dispatchEvent(new Event(LEADS_CHANGED_EVENT))
      }}
      onDecline={async (lead) => {
        await declineLeadOffer(lead)
        dismiss(lead)
      }}
      onExpire={dismiss}
      onMinimize={minimize}
    />
  )
}

export default NewLeadWatcher
