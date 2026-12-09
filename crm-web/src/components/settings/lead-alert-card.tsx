import { playAlertSound } from '@/utils/alert-sound'
import { cardClass } from './settings-styles'

/** "Alertas e Notificações de Leads" (configurações do corretor): explica o alerta de lead novo e testa o som. */
function LeadAlertCard() {
  return (
    <section className={`xl:col-span-7 ${cardClass} flex flex-col gap-4`}>
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
          notifications
        </span>
        <h2 className="font-headline text-headline-md text-light-on-surface">Alertas e Notificações de Leads</h2>
      </div>

      <div className="p-3.5 rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="font-body text-title-md text-light-on-surface">Alerta Sonoro e Pop-up de Lead Recebido</span>
          <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
            Quando a Roleta do Dia ou o gerente encaminha um lead para você, um alerta surge em qualquer tela com aviso
            sonoro. Ele permanece até você confirmar ciência (iniciar o atendimento, abrir o pipeline ou "Depois"),
            mesmo se você fechar o navegador ou recarregar a tela.
          </p>
        </div>
        <button
          type="button"
          onClick={playAlertSound}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md shadow-sm hover:opacity-90 transition-opacity"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">volume_up</span>
          <span>Testar Som de Alerta</span>
        </button>
      </div>

      <p className="flex items-start gap-1.5 font-body text-body-sm text-light-on-surface-variant text-pretty">
        <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">info</span>
        <span>
          Dica: os navegadores exigem ao menos um clique na página para habilitar o áudio automático. O CRM libera o som
          logo na primeira interação.
        </span>
      </p>
    </section>
  )
}

export default LeadAlertCard
