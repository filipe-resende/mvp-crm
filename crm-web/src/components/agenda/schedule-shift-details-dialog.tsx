import { useState } from 'react'
import { ApiError } from '@/services/api'
import { deleteScheduleShift } from '@/services/agenda.service'
import type { ScheduleShift } from '@/types/agenda'
import { SHIFT_KIND_LABEL, shiftTime } from '@/utils/agenda'
import { formatShortDate } from '@/utils/format'
import { SHIFT_ICON } from './agenda-styles'
import DialogShell from './dialog-shell'

interface ScheduleShiftDetailsDialogProps {
  shift: ScheduleShift
  brokerName: string
  /** Gerência remove o turno; o corretor só consulta. */
  canDelete: boolean
  onClose: () => void
  onDeleted: (id: string) => void
}

/** Detalhes de um turno de escala, com "Remover turno" para a gerência (confirmação no próprio modal). */
function ScheduleShiftDetailsDialog({ shift, brokerName, canDelete, onClose, onDeleted }: ScheduleShiftDetailsDialogProps) {
  const [isConfirming, setIsConfirming] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete() {
    setIsDeleting(true)
    setError(null)
    try {
      await deleteScheduleShift(shift.id)
      onDeleted(shift.id)
    } catch (caught) {
      setError(caught instanceof ApiError && caught.detail ? caught.detail : 'O turno não foi removido. Tente de novo.')
      setIsDeleting(false)
    }
  }

  return (
    <DialogShell
      titleId="modal-detalhes-turno-title"
      icon={SHIFT_ICON[shift.kind]}
      title={SHIFT_KIND_LABEL[shift.kind]}
      isBusy={isDeleting}
      onClose={onClose}
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 font-body text-body-md">
        <dt className="text-light-on-surface-variant">Corretor</dt>
        <dd className="text-light-on-surface font-semibold">{brokerName}</dd>
        <dt className="text-light-on-surface-variant">Dia</dt>
        <dd className="text-light-on-surface tabular-nums">{formatShortDate(shift.date)}</dd>
        <dt className="text-light-on-surface-variant">Horário</dt>
        <dd className="text-light-on-surface tabular-nums">
          {shiftTime(shift.startsAt)} às {shiftTime(shift.endsAt)}
        </dd>
        {shift.description && (
          <>
            <dt className="text-light-on-surface-variant">Observações</dt>
            <dd className="text-light-on-surface whitespace-pre-line">{shift.description}</dd>
          </>
        )}
      </dl>

      {error && (
        <p role="alert" className="font-body text-body-sm text-light-error">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-light-outline-variant/40">
        {canDelete && !isConfirming && (
          <button
            type="button"
            onClick={() => setIsConfirming(true)}
            className="mr-auto px-3 py-2 rounded-lg font-body text-label-md text-light-error hover:bg-light-error-container transition-colors"
          >
            Remover turno
          </button>
        )}
        {isConfirming ? (
          <>
            <span className="mr-auto font-body text-body-sm text-light-on-surface">Remover este turno da escala?</span>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setIsConfirming(false)}
              className="px-4 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-label-md text-light-on-surface hover:bg-light-surface-container-low transition-colors disabled:opacity-60"
            >
              Manter
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => void handleDelete()}
              className="px-4 py-2 rounded-lg bg-light-error text-light-on-error font-body text-label-md font-semibold hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              {isDeleting ? 'Removendo...' : 'Remover turno'}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-label-md text-light-on-surface hover:bg-light-surface-container-low transition-colors"
          >
            Fechar
          </button>
        )}
      </div>
    </DialogShell>
  )
}

export default ScheduleShiftDetailsDialog
