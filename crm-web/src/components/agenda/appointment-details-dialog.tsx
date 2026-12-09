import { useState, type ReactNode } from 'react'
import { deleteAppointment, updateAppointmentStatus } from '@/services/agenda.service'
import type { Appointment, AppointmentStatus } from '@/types/agenda'
import { ALERT_OPTIONS, formatAppointmentSlot, KIND_LABEL, STATUS_LABEL } from '@/utils/agenda'
import { buildWhatsAppUrl } from '@/utils/format'
import { badgeClass, STATUS_BADGE_CLASS } from './agenda-styles'
import DialogShell from './dialog-shell'

interface AppointmentDetailsDialogProps {
  appointment: Appointment
  standName: string
  /** undefined esconde a linha (visão do corretor: a agenda é só dele). */
  brokerName?: string | null
  onClose: () => void
  onUpdated: (appointment: Appointment) => void
  onDeleted: (id: string) => void
}

const STATUS_ACTIONS: { status: AppointmentStatus; label: string; icon: string }[] = [
  { status: 'confirmada', label: 'Confirmar', icon: 'check_circle' },
  { status: 'realizada', label: 'Realizada', icon: 'task_alt' },
  { status: 'nao-compareceu', label: 'Não compareceu', icon: 'person_off' },
  { status: 'cancelada', label: 'Cancelar', icon: 'block' },
  { status: 'agendada', label: 'Reabrir', icon: 'restart_alt' },
]

const actionClass =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest font-body text-label-md text-light-on-surface hover:bg-light-surface-container-low transition-colors disabled:opacity-60 disabled:cursor-not-allowed'

function DetailRow({ icon, label, children }: { icon: string; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="material-symbols-outlined text-title-md text-light-on-surface-variant mt-0.5" aria-hidden="true">
        {icon}
      </span>
      <div className="flex flex-col min-w-0">
        <span className="font-body text-label-sm uppercase tracking-wide text-light-on-surface-variant">{label}</span>
        <span className="font-body text-body-md text-light-on-surface break-words">{children}</span>
      </div>
    </div>
  )
}

function AppointmentDetailsDialog({
  appointment,
  standName,
  brokerName,
  onClose,
  onUpdated,
  onDeleted,
}: AppointmentDetailsDialogProps) {
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)

  const alertLabels = ALERT_OPTIONS.filter((option) => appointment.alertMinutes.includes(option.value)).map(
    (option) => option.label,
  )

  async function changeStatus(status: AppointmentStatus) {
    setIsBusy(true)
    setError(null)
    try {
      onUpdated(await updateAppointmentStatus(appointment.id, status))
    } catch {
      setError(
        status === 'agendada' || status === 'confirmada'
          ? 'Não foi possível atualizar: o corretor pode já ter outro compromisso nesse horário.'
          : 'Não foi possível atualizar o status. Tente novamente.',
      )
    } finally {
      setIsBusy(false)
    }
  }

  async function handleDelete() {
    setIsBusy(true)
    setError(null)
    try {
      await deleteAppointment(appointment.id)
      onDeleted(appointment.id)
    } catch {
      setError('Não foi possível excluir o agendamento. Tente novamente.')
      setIsBusy(false)
    }
  }

  return (
    <DialogShell
      titleId="modal-detalhes-title"
      icon="event_available"
      title={appointment.title}
      isBusy={isBusy}
      onClose={onClose}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${badgeClass} ${STATUS_BADGE_CLASS[appointment.status]}`}>
          {STATUS_LABEL[appointment.status]}
        </span>
        <span className={`${badgeClass} bg-light-surface-container text-light-on-surface-variant`}>
          {KIND_LABEL[appointment.kind]}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <DetailRow icon="schedule" label="Quando">
          {formatAppointmentSlot(appointment)} ({appointment.durationMinutes} min)
        </DetailRow>
        <DetailRow icon="storefront" label="Stand">{standName}</DetailRow>
        <DetailRow icon="person" label="Lead">
          {appointment.leadName}
          <br />
          <a
            href={buildWhatsAppUrl(appointment.leadPhone)}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-mono-sm text-light-primary hover:underline"
          >
            {appointment.leadPhone}
          </a>
        </DetailRow>
        {brokerName !== undefined && (
          <DetailRow icon="badge" label="Corretor">{brokerName ?? 'Sem corretor'}</DetailRow>
        )}
        <DetailRow icon="volume_up" label="Alertas">
          {alertLabels.length > 0 ? alertLabels.join(', ') : 'Nenhum'}
        </DetailRow>
        {appointment.notes && <DetailRow icon="notes" label="Observações">{appointment.notes}</DetailRow>}
      </div>

      <div className="flex flex-col gap-2 pt-4 border-t border-light-outline-variant/30">
        <span className="font-body text-label-md font-semibold text-light-on-surface">Atualizar status</span>
        <div className="flex flex-wrap gap-2">
          {STATUS_ACTIONS.filter((action) => action.status !== appointment.status).map((action) => (
            <button
              key={action.status}
              type="button"
              disabled={isBusy}
              onClick={() => void changeStatus(action.status)}
              className={actionClass}
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">{action.icon}</span>
              {action.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="font-body text-body-sm text-light-error">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-2.5 pt-4 border-t border-light-outline-variant/30">
        {isConfirmingDelete ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-body text-body-sm text-light-on-surface">Excluir definitivamente?</span>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleDelete()}
              className="px-3 py-1.5 rounded-md bg-light-error text-light-on-error font-body text-label-md hover:opacity-90 disabled:opacity-60"
            >
              Sim, excluir
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setIsConfirmingDelete(false)}
              className={actionClass}
            >
              Não
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setIsConfirmingDelete(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-light-error font-body text-label-md hover:bg-light-error-container transition-colors disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">delete</span>
            Excluir
          </button>
        )}
        <button
          type="button"
          disabled={isBusy}
          onClick={onClose}
          className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60"
        >
          Fechar
        </button>
      </div>
    </DialogShell>
  )
}

export default AppointmentDetailsDialog
