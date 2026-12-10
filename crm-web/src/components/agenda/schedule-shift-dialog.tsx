import { useState, type FormEvent } from 'react'
import { ApiError } from '@/services/api'
import { createScheduleShift } from '@/services/agenda.service'
import type { ScheduleShift, ScheduleShiftKind } from '@/types/agenda'
import type { Broker } from '@/types/pipeline'
import { SHIFT_KIND_LABEL, todayIsoDate } from '@/utils/agenda'
import DialogShell from './dialog-shell'

interface ScheduleShiftDialogProps {
  brokers: Broker[]
  /** Dia sugerido ao abrir (o dia de referência da agenda). */
  initialDate?: string
  onClose: () => void
  onCreated: (shift: ScheduleShift) => void
}

interface FormErrors {
  brokerId?: string
  date?: string
  time?: string
}

// Visual do modelo "Novo Turno de Escala": rótulos em negrito, campos preenchidos e arredondados.
const labelTextClass = 'font-body text-label-md font-semibold text-light-on-surface'
const fieldBase =
  'w-full rounded-lg bg-light-surface-container-low px-3 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/70 focus:border-light-primary focus:ring-light-primary'
const errorTextClass = 'font-body text-label-sm font-medium text-light-error'
const KIND_OPTIONS = Object.keys(SHIFT_KIND_LABEL) as ScheduleShiftKind[]

function fieldBorder(hasError: boolean): string {
  return hasError ? 'border-light-error' : 'border-light-outline-variant/60'
}

function submitErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.detail) return error.detail
  if (error instanceof ApiError && error.status === 409) return 'O corretor já está escalado nesse horário.'
  if (error instanceof ApiError && error.status === 403) return 'Você só pode escalar corretores da sua equipe.'
  return 'O turno não foi salvo. Confira a conexão e tente de novo.'
}

/** Modal "Novo Turno de Escala" (gerência): corretor, tipo, descrição, dia e horário de início e fim. */
function ScheduleShiftDialog({ brokers, initialDate, onClose, onCreated }: ScheduleShiftDialogProps) {
  const [brokerId, setBrokerId] = useState(brokers[0]?.id ?? '')
  const [kind, setKind] = useState<ScheduleShiftKind>('plantao-stand')
  const [description, setDescription] = useState('')
  const [date, setDate] = useState(initialDate ?? todayIsoDate())
  const [startsAt, setStartsAt] = useState('08:00')
  const [endsAt, setEndsAt] = useState('17:00')
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validation: FormErrors = {
      brokerId: brokerId ? undefined : 'Escolha o corretor escalado.',
      date: date ? undefined : 'Informe a data do plantão.',
      time:
        !startsAt || !endsAt
          ? 'Informe a hora de início e a de fim.'
          : endsAt <= startsAt
            ? 'A hora de fim deve ser depois da hora de início.'
            : undefined,
    }
    setErrors(validation)
    if (Object.values(validation).some(Boolean)) return

    setIsSaving(true)
    setSubmitError(null)
    try {
      onCreated(
        await createScheduleShift({
          brokerId,
          kind,
          description: description.trim() || null,
          date,
          startsAt: `${startsAt}:00`,
          endsAt: `${endsAt}:00`,
        }),
      )
    } catch (error) {
      setSubmitError(submitErrorMessage(error))
      setIsSaving(false)
    }
  }

  return (
    <DialogShell
      titleId="modal-turno-escala-title"
      icon="calendar_month"
      title="Novo Turno de Escala"
      isBusy={isSaving}
      onClose={onClose}
    >
      <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className={labelTextClass}>Corretor Escalado</span>
          <select
            value={brokerId}
            onChange={(event) => {
              setBrokerId(event.target.value)
              setErrors((current) => ({ ...current, brokerId: undefined }))
            }}
            aria-invalid={Boolean(errors.brokerId)}
            className={`${fieldBase} ${fieldBorder(Boolean(errors.brokerId))}`}
          >
            {brokers.length === 0 && <option value="">Nenhum corretor na equipe</option>}
            {brokers.map((broker) => (
              <option key={broker.id} value={broker.id}>
                {broker.name}
              </option>
            ))}
          </select>
          {errors.brokerId && <span className={errorTextClass}>{errors.brokerId}</span>}
        </label>

        <label className="flex flex-col gap-1.5">
          <span className={labelTextClass}>Tipo de Escala</span>
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as ScheduleShiftKind)}
            className={`${fieldBase} ${fieldBorder(false)}`}
          >
            {KIND_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {SHIFT_KIND_LABEL[option]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className={labelTextClass}>Descrição / Observações</span>
          <input
            type="text"
            maxLength={500}
            placeholder="Detalhes adicionais do plantão..."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={`${fieldBase} ${fieldBorder(false)}`}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className={labelTextClass}>Data do Plantão</span>
          <input
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value)
              setErrors((current) => ({ ...current, date: undefined }))
            }}
            aria-invalid={Boolean(errors.date)}
            className={`${fieldBase} font-mono tabular-nums ${fieldBorder(Boolean(errors.date))}`}
          />
          {errors.date && <span className={errorTextClass}>{errors.date}</span>}
        </label>

        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className={labelTextClass}>Hora Início (Brasília)</span>
              <input
                type="time"
                value={startsAt}
                onChange={(event) => {
                  setStartsAt(event.target.value)
                  setErrors((current) => ({ ...current, time: undefined }))
                }}
                aria-invalid={Boolean(errors.time)}
                className={`${fieldBase} font-mono tabular-nums ${fieldBorder(Boolean(errors.time))}`}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelTextClass}>Hora Fim (Brasília)</span>
              <input
                type="time"
                value={endsAt}
                onChange={(event) => {
                  setEndsAt(event.target.value)
                  setErrors((current) => ({ ...current, time: undefined }))
                }}
                aria-invalid={Boolean(errors.time)}
                className={`${fieldBase} font-mono tabular-nums ${fieldBorder(Boolean(errors.time))}`}
              />
            </label>
          </div>
          {errors.time && <span className={errorTextClass}>{errors.time}</span>}
        </div>

        {submitError && (
          <p role="alert" className="font-body text-body-sm text-light-error">
            {submitError}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-label-md text-light-on-surface hover:bg-light-surface-container-low transition-colors disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSaving || brokers.length === 0}
            className="px-4 py-2.5 rounded-lg bg-accent text-white font-body text-label-md font-semibold shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSaving ? 'Adicionando...' : 'Adicionar Turno'}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

export default ScheduleShiftDialog
