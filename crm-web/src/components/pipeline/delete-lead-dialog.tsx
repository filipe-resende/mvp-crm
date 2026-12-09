import DialogShell from '@/components/agenda/dialog-shell'
import type { Lead } from '@/types/pipeline'

interface DeleteLeadDialogProps {
  lead: Lead
  onClose: () => void
  onConfirm: () => void
}

function DeleteLeadDialog({ lead, onClose, onConfirm }: DeleteLeadDialogProps) {
  return (
    <DialogShell
      titleId="modal-excluir-lead-title"
      icon="delete_forever"
      title="Excluir Lead"
      description="Esta ação não pode ser desfeita."
      isBusy={false}
      onClose={onClose}
    >
      <p className="font-body text-body-md text-light-on-surface">
        Tem certeza de que deseja excluir o lead <strong className="font-semibold">{lead.name}</strong>?
      </p>

      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-light-outline-variant/40">
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="px-4 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant/60 font-body text-label-md text-light-on-surface hover:bg-light-surface-variant/50 transition-colors"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-4 py-2 rounded-md bg-light-error text-light-on-error font-body text-label-md font-semibold shadow-sm hover:opacity-90 transition-opacity"
        >
          Excluir Lead
        </button>
      </div>
    </DialogShell>
  )
}

export default DeleteLeadDialog
