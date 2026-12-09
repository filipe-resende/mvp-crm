import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  fetchUnseenReceivedLeads,
  markLeadSeen,
  NEW_LEADS_POLL_MS,
  startLeadAttendance,
} from '@/services/new-leads.service'
import type { Lead } from '@/types/pipeline'
import NewLeadAlert from './new-lead-alert'

/** Evento disparado quando leads do corretor mudam fora da tela (o pipeline aberto recarrega). */
export const LEADS_CHANGED_EVENT = 'mvp-crm:leads-changed'

/**
 * Checa a cada minuto se o corretor recebeu leads novos (roleta do dia ou encaminhamento) e mostra o alerta, um
 * lead por vez, sobre qualquer tela. Cada lead é avisado uma vez por navegador.
 */
function NewLeadWatcher({ brokerId }: { brokerId: string }) {
  const navigate = useNavigate()
  const [queue, setQueue] = useState<Lead[]>([])

  useEffect(() => {
    let isCancelled = false
    async function check() {
      try {
        const leads = await fetchUnseenReceivedLeads(brokerId)
        if (isCancelled || leads.length === 0) return
        setQueue((current) => {
          const known = new Set(current.map((lead) => lead.id))
          const fresh = leads.filter((lead) => !known.has(lead.id))
          if (fresh.length > 0) window.dispatchEvent(new Event(LEADS_CHANGED_EVENT))
          return fresh.length > 0 ? [...current, ...fresh] : current
        })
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

  const dismiss = useCallback(
    (lead: Lead) => {
      markLeadSeen(brokerId, lead.id)
      setQueue((current) => current.filter((item) => item.id !== lead.id))
    },
    [brokerId],
  )

  const current = queue[0]
  if (!current) return null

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
      onOpenPipeline={(lead) => {
        dismiss(lead)
        navigate('/pipeline')
      }}
      onDismiss={dismiss}
    />
  )
}

export default NewLeadWatcher
