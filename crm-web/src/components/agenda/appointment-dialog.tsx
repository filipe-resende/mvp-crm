import { useState, type FormEvent } from 'react'
import { ApiError } from '@/services/api'
import { createAppointment } from '@/services/agenda.service'
import type { AlertMinutes, Appointment, AppointmentKind, NewAppointment, Stand } from '@/types/agenda'
import type { Broker, Lead } from '@/types/pipeline'
import {
  ALERT_OPTIONS,
  defaultStartValue,
  KIND_LABEL,
  KIND_TITLE,
  toScheduledAt,
  validateStartValue,
} from '@/utils/agenda'
import DialogShell from './dialog-shell'

interface AppointmentDialogProps {
  stands: Stand[]
  brokers: Broker[]
  leads: Lead[]
  /** Lead já escolhido ao abrir (ex.: "Agendar lead" no pipeline). */
  initialLeadId?: string
  onClose: () => void
  onCreated: (appointment: Appointment) => void
  /** Visão do corretor (modelo `novo_agendamento`): o responsável é sempre ele mesmo, sem o campo de corretor. */
  isBrokerView?: boolean
}

interface FormErrors {
  title?: string
  leadId?: string
  start?: string
}

// Classes copiadas do modelo pages_models/corretores/novo_agendamento_jpaiva_imob_corretor.
const labelTextClass = 'font-body text-label-md text-light-on-surface'
const fieldBase =
  'w-full rounded-md bg-light-surface-container-low font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary'
const placeholderClass = 'placeholder:text-light-on-surface-variant/70'
const errorTextClass = 'font-body text-label-sm font-medium text-light-error'
const KIND_OPTIONS = Object.keys(KIND_LABEL) as AppointmentKind[]

function fieldBorder(hasError: boolean): string {
  return hasError ? 'border-light-error' : 'border-light-outline-variant/60'
}

function submitErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    return 'O corretor já tem um compromisso nesse horário. Escolha outro horário ou outro corretor.'
  }
  if (error instanceof ApiError && error.status === 400) {
    return 'A API recusou os dados do agendamento. Confira o horário (07h às 22h), o lead e o stand.'
  }
  return 'Não foi possível salvar o agendamento. Tente novamente.'
}

function AppointmentDialog({
  stands,
  brokers,
  leads,
  initialLeadId = '',
  onClose,
  onCreated,
  isBrokerView = false,
}: AppointmentDialogProps) {
  const [title, setTitle] = useState(() => {
    const lead = leads.find((item) => item.id === initialLeadId)
    return lead ? `${KIND_TITLE.visita} — ${lead.name}` : ''
  })
  const [isTitleEdited, setIsTitleEdited] = useState(false)
  const [kind, setKind] = useState<AppointmentKind>('visita')
  const [standId, setStandId] = useState(stands[0]?.id ?? '')
  const [start, setStart] = useState(defaultStartValue)
  const [leadId, setLeadId] = useState(initialLeadId)
  const [brokerId, setBrokerId] = useState('')
  const [notes, setNotes] = useState('')
  const [alerts, setAlerts] = useState<AlertMinutes[]>(ALERT_OPTIONS.map((option) => option.value))
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const selectedLead = leads.find((lead) => lead.id === leadId)
  const leadBroker = brokers.find((broker) => broker.id === selectedLead?.brokerId)

  // Enquanto o usuário não digitar um título, ele acompanha o tipo e o lead escolhidos.
  function suggestTitle(nextKind: AppointmentKind, nextLeadId: string) {
    if (isTitleEdited) return
    const lead = leads.find((item) => item.id === nextLeadId)
    setTitle(lead ? `${KIND_TITLE[nextKind]} — ${lead.name}` : '')
  }

  function toggleAlert(value: AlertMinutes) {
    setAlerts((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validation: FormErrors = {
      title: title.trim() ? undefined : 'Informe o título do agendamento.',
      leadId: leadId ? undefined : 'Todo agendamento requer um lead vinculado.',
      start: validateStartValue(start) ?? undefined,
    }
    setErrors(validation)
    if (Object.values(validation).some(Boolean)) return

    const input: NewAppointment = {
      title: title.trim(),
      kind,
      standId,
      leadId,
      brokerId: brokerId || null,
      scheduledAt: toScheduledAt(start),
      notes: notes.trim() || null,
      alertMinutes: alerts,
    }

    setIsSaving(true)
    setSubmitError(null)
    try {
      onCreated(await createAppointment(input))
    } catch (error) {
      setSubmitError(submitErrorMessage(error))
      setIsSaving(false)
    }
  }

  return (
    <DialogShell
      titleId="modal-agendamento-title"
      icon="calendar_month"
      title="Agendar Visita / Compromisso no Stand"
      description="Reserve um horário no Stand e configure alertas com som. A visita aparecerá imediatamente no calendário."
      isBusy={isSaving}
      onClose={onClose}
    >
      <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3.5">
        <label className="flex flex-col gap-1">
          <span className={labelTextClass}>Título do Agendamento *</span>
          <input
            type="text"
            placeholder="Ex: Visita Ap. Decorado com Rodrigo Medeiros"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              setIsTitleEdited(event.target.value.trim() !== '')
              setErrors((current) => ({ ...current, title: undefined }))
            }}
            aria-invalid={Boolean(errors.title)}
            className={`${fieldBase} ${placeholderClass} px-3 py-2 ${fieldBorder(Boolean(errors.title))}`}
          />
          {errors.title && <span className={errorTextClass}>{errors.title}</span>}
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>Tipo de Evento</span>
            <select
              value={kind}
              onChange={(event) => {
                const next = event.target.value as AppointmentKind
                setKind(next)
                suggestTitle(next, leadId)
              }}
              className={`${fieldBase} py-2 ${fieldBorder(false)}`}
            >
              {KIND_OPTIONS.map((option) => (
                <option key={option} value={option}>{KIND_LABEL[option]}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>Stand de Vendas</span>
            <select
              value={standId}
              onChange={(event) => setStandId(event.target.value)}
              className={`${fieldBase} py-2 ${fieldBorder(false)}`}
            >
              {stands.map((stand) => (
                <option key={stand.id} value={stand.id}>{stand.name}</option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className={labelTextClass}>Data e Horário de Início *</span>
          <input
            type="datetime-local"
            value={start}
            onChange={(event) => {
              setStart(event.target.value)
              setErrors((current) => ({ ...current, start: undefined }))
            }}
            aria-invalid={Boolean(errors.start)}
            className={`${fieldBase} px-3 py-2 font-mono tabular-nums ${fieldBorder(Boolean(errors.start))}`}
          />
          {errors.start && <span className={errorTextClass}>{errors.start}</span>}
        </label>

        <div className="flex flex-col gap-1">
          <label htmlFor="select-lead-vinculado" className={labelTextClass}>Lead Vinculado *</label>
          <select
            id="select-lead-vinculado"
            value={leadId}
            onChange={(event) => {
              setLeadId(event.target.value)
              suggestTitle(kind, event.target.value)
              setErrors((current) => ({ ...current, leadId: undefined }))
            }}
            aria-invalid={Boolean(errors.leadId)}
            className={`${fieldBase} py-2 ${
              errors.leadId ? 'border-light-error' : leadId ? 'border-light-outline-variant/60' : 'border-warning'
            }`}
          >
            <option value="">Selecione obrigatoriamente um lead...</option>
            {leads.map((lead) => (
              <option key={lead.id} value={lead.id}>
                {lead.name} — {lead.primaryPhone}
              </option>
            ))}
          </select>
          <span
            className={
              errors.leadId ? errorTextClass : 'font-body text-label-sm font-medium text-on-warning-container'
            }
          >
            {errors.leadId ?? '* Todo agendamento de visita requer um lead vinculado.'}
          </span>
        </div>

        {/* Campo extra da visão da gerência: no modelo do corretor o responsável é sempre ele mesmo. */}
        {!isBrokerView && (
          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>Corretor Responsável</span>
            <select
              value={brokerId}
              onChange={(event) => setBrokerId(event.target.value)}
              className={`${fieldBase} py-2 ${fieldBorder(false)}`}
            >
              <option value="">
                {leadBroker ? `Corretor do lead (${leadBroker.name})` : 'Corretor do lead'}
              </option>
              {brokers.map((broker) => (
                <option key={broker.id} value={broker.id}>{broker.name}</option>
              ))}
            </select>
          </label>
        )}

        <label className="flex flex-col gap-1">
          <span className={labelTextClass}>Observações (Opcional)</span>
          <textarea
            rows={3}
            placeholder="Ex: Levar pasta de apresentação, cliente focado em 2 quartos..."
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className={`${fieldBase} ${placeholderClass} px-3 py-2 ${fieldBorder(false)}`}
          />
        </label>

        <fieldset className="p-3.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant/50 flex flex-col gap-2.5">
          <legend className="sr-only">Níveis de Notificação com Alerta Sonoro</legend>
          <div className="flex items-center gap-1.5 text-light-primary">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">volume_up</span>
            <span className="font-body text-label-md font-semibold">Níveis de Notificação com Alerta Sonoro</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {ALERT_OPTIONS.map((option) => (
              <label
                key={option.value}
                className="inline-flex items-center gap-2 font-body text-body-sm text-light-on-surface cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={alerts.includes(option.value)}
                  onChange={() => toggleAlert(option.value)}
                  className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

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
            {isSaving ? 'Salvando...' : 'Confirmar Agendamento'}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

export default AppointmentDialog
