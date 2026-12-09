import { useState, type FormEvent } from 'react'
import DialogShell from '@/components/agenda/dialog-shell'
import { borderClass, inputClass, selectClass } from '@/components/lead/form-styles'
import type { Broker, Lead } from '@/types/pipeline'
import { brokerDisplayName } from '@/utils/proposal'

interface ForwardLeadsDialogProps {
  /** Um lead (botão Encaminhar do cartão) ou vários (Encaminhar em massa). */
  leads: Lead[]
  brokers: Broker[]
  onClose: () => void
  /** Encaminha os leads; devolve `true` se todos foram gravados (o modal então é fechado por quem abriu). */
  onConfirm: (toBrokerId: string, note: string) => Promise<boolean>
}

const NOTE_MAX_LENGTH = 500

function ForwardLeadsDialog({ leads, brokers, onClose, onConfirm }: ForwardLeadsDialogProps) {
  const [brokerId, setBrokerId] = useState('')
  const [note, setNote] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const singleLead = leads.length === 1 ? leads[0] : null
  // Com um lead só, o corretor atual dele não aparece como destino.
  const sortedBrokers = brokers
    .filter((broker) => !singleLead || broker.id !== singleLead.brokerId)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  const leadsLabel = singleLead ? 'o lead' : `${leads.length} leads`

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!brokerId) {
      setFieldError('Selecione o corretor que vai receber os leads.')
      return
    }

    setIsSaving(true)
    setSubmitError(null)
    const isDone = await onConfirm(brokerId, note)
    if (!isDone) {
      setSubmitError(
        singleLead
          ? 'Não foi possível encaminhar o lead. Tente novamente.'
          : 'Alguns leads não foram encaminhados. Tente novamente.',
      )
      setIsSaving(false)
    }
  }

  return (
    <DialogShell
      titleId="modal-encaminhar-massa-title"
      icon="forward_to_inbox"
      title={singleLead ? 'Encaminhar Lead' : 'Encaminhar Leads em Massa'}
      description={
        singleLead
          ? `Você está prestes a encaminhar o lead ${singleLead.name}.`
          : `Você está prestes a encaminhar ${leadsLabel}.`
      }
      isBusy={isSaving}
      onClose={onClose}
    >
      <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="font-body text-label-md text-light-on-surface">
            Selecione o Corretor Destinatário *
          </span>
          <select
            autoFocus
            value={brokerId}
            disabled={isSaving}
            aria-invalid={Boolean(fieldError)}
            onChange={(event) => {
              setBrokerId(event.target.value)
              setFieldError(null)
            }}
            className={`${selectClass} ${borderClass(Boolean(fieldError))}`}
          >
            <option value="">Selecione o corretor</option>
            {sortedBrokers.map((broker) => (
              <option key={broker.id} value={broker.id}>
                {brokerDisplayName(broker.name)}
              </option>
            ))}
          </select>
          {fieldError && (
            <span className="font-body text-label-sm font-medium text-light-error">{fieldError}</span>
          )}
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-body text-label-md text-light-on-surface">
            Observação / Contexto da Tratativa (opcional)
          </span>
          <textarea
            rows={3}
            maxLength={NOTE_MAX_LENGTH}
            value={note}
            disabled={isSaving}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Ex: Clientes interessados em 2 quartos no Silva Lobo; já receberam a tabela."
            className={`${inputClass} border-light-outline-variant/60 resize-y`}
          />
          <span className="font-body text-label-sm text-light-on-surface-variant">
            {singleLead
              ? 'Fica registrada nas observações do lead.'
              : 'Fica registrada nas observações de cada lead encaminhado.'}
          </span>
        </label>

        {submitError && (
          <p role="alert" className="font-body text-body-sm text-light-error">
            {submitError}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-light-outline-variant/40">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant/60 font-body text-label-md text-light-on-surface hover:bg-light-surface-variant/50 transition-colors disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md font-semibold shadow-sm hover:bg-light-primary-container transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSaving ? 'Encaminhando...' : `Encaminhar ${leadsLabel}`}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

export default ForwardLeadsDialog
