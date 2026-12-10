import { useState, type FormEvent } from 'react'
import DialogShell from '@/components/agenda/dialog-shell'
import { inputClass } from '@/components/lead/form-styles'
import type { Lead } from '@/types/pipeline'

interface MoveLeadDialogProps {
  lead: Lead
  fromStageName: string
  toStageName: string
  onClose: () => void
  /** Move o lead; devolve `true` se gravou (o modal então é fechado por quem abriu). */
  onConfirm: (note: string) => Promise<boolean>
}

const NOTE_MAX_LENGTH = 500

/** Mudança de coluna no pipeline (arrastar ou "Mover"): confirma e registra uma observação opcional no lead. */
function MoveLeadDialog({ lead, fromStageName, toStageName, onClose, onConfirm }: MoveLeadDialogProps) {
  const [note, setNote] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSaving(true)
    setSubmitError(null)
    const isDone = await onConfirm(note)
    if (!isDone) {
      setSubmitError('Não foi possível mover o lead. Tente novamente.')
      setIsSaving(false)
    }
  }

  return (
    <DialogShell
      titleId="modal-mover-lead-title"
      icon="drive_file_move"
      title="Mover Lead"
      description={`${lead.name}: de ${fromStageName} para ${toStageName}.`}
      isBusy={isSaving}
      onClose={onClose}
    >
      <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="font-body text-label-md text-light-on-surface">Observação (opcional)</span>
          <textarea
            autoFocus
            rows={3}
            maxLength={NOTE_MAX_LENGTH}
            value={note}
            disabled={isSaving}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Ex: Cliente pediu retorno na sexta; prefere 2 quartos no Silva Lobo."
            className={`${inputClass} border-light-outline-variant/60 resize-y`}
          />
          <span className="font-body text-label-sm text-light-on-surface-variant">
            Fica registrada nas observações do lead.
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
            {isSaving ? 'Movendo...' : 'Mover Lead'}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

export default MoveLeadDialog
