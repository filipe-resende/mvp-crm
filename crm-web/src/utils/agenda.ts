import type { AlertMinutes, Appointment, AppointmentKind, AppointmentStatus, ScheduleShift, ScheduleShiftKind } from '@/types/agenda'
import { toSaoPauloIsoString } from './format'

// Datas da agenda são strings aaaa-mm-dd no horário de Brasília. As contas usam UTC para não
// depender do fuso do navegador.

export const AGENDA_OPENS_AT = 7
export const AGENDA_LAST_START = 22
export const AGENDA_HOURS = Array.from(
  { length: AGENDA_LAST_START - AGENDA_OPENS_AT + 1 },
  (_, index) => AGENDA_OPENS_AT + index,
)

export const WEEKDAY_LABELS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']

const MONTH_LABELS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

export const KIND_LABEL: Record<AppointmentKind, string> = {
  visita: 'Agendar Visita',
  proposta: 'Reunião de Proposta',
  stand: 'Atendimento Stand',
  retorno: 'Retorno Presencial',
}

/** Prefixo do título sugerido ao escolher o tipo e o lead. */
export const KIND_TITLE: Record<AppointmentKind, string> = {
  visita: 'Visita ao decorado',
  proposta: 'Reunião de proposta',
  stand: 'Atendimento no stand',
  retorno: 'Retorno presencial',
}

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  agendada: 'Agendada',
  confirmada: 'Confirmada',
  realizada: 'Realizada',
  'nao-compareceu': 'Não compareceu',
  cancelada: 'Cancelada',
}

export const ALERT_OPTIONS: { value: AlertMinutes; label: string }[] = [
  { value: 60, label: '1h antes' },
  { value: 30, label: '30min antes' },
  { value: 5, label: '5min antes' },
  { value: 0, label: 'Na hora exata' },
]

function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`)
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function todayIsoDate(): string {
  return toSaoPauloIsoString(new Date()).slice(0, 10)
}

export function addDays(isoDate: string, days: number): string {
  const date = toUtcDate(isoDate)
  date.setUTCDate(date.getUTCDate() + days)
  return toIsoDate(date)
}

/** Primeiro dia do mês deslocado em `months` meses. */
export function addMonths(isoDate: string, months: number): string {
  const date = toUtcDate(isoDate)
  return toIsoDate(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1)))
}

/** Domingo da semana da data. */
export function startOfWeek(isoDate: string): string {
  return addDays(isoDate, -toUtcDate(isoDate).getUTCDay())
}

export function weekDays(isoDate: string): string[] {
  const sunday = startOfWeek(isoDate)
  return Array.from({ length: 7 }, (_, index) => addDays(sunday, index))
}

export function monthRange(isoDate: string): [string, string] {
  const first = addMonths(isoDate, 0)
  return [first, addDays(addMonths(isoDate, 1), -1)]
}

export function dayOfMonth(isoDate: string): number {
  return Number(isoDate.slice(8, 10))
}

export function weekdayLabel(isoDate: string): string {
  return WEEKDAY_LABELS[toUtcDate(isoDate).getUTCDay()] ?? ''
}

export function formatMonthYear(isoDate: string): string {
  const month = MONTH_LABELS[Number(isoDate.slice(5, 7)) - 1] ?? ''
  return `${month} de ${isoDate.slice(0, 4)}`
}

/** "Dezembro de 2026" ou, quando a semana cruza meses, "Novembro – Dezembro de 2026". */
export function formatWeekLabel(isoDate: string): string {
  const days = weekDays(isoDate)
  const first = days[0] ?? isoDate
  const last = days[6] ?? isoDate
  if (first.slice(0, 7) === last.slice(0, 7)) return formatMonthYear(first)
  const firstMonth = MONTH_LABELS[Number(first.slice(5, 7)) - 1] ?? ''
  return first.slice(0, 4) === last.slice(0, 4)
    ? `${firstMonth} – ${formatMonthYear(last)}`
    : `${formatMonthYear(first)} – ${formatMonthYear(last)}`
}

// A API devolve scheduledAt sempre em -03:00, então data e hora saem direto da string.
export function appointmentDate(appointment: Appointment): string {
  return appointment.scheduledAt.slice(0, 10)
}

export function appointmentTime(appointment: Appointment): string {
  return appointment.scheduledAt.slice(11, 16)
}

export function appointmentHour(appointment: Appointment): number {
  return Number(appointment.scheduledAt.slice(11, 13))
}

/** "SEG 07/12 · 10:00". */
export function formatAppointmentSlot(appointment: Appointment): string {
  const date = appointmentDate(appointment)
  return `${weekdayLabel(date)} ${date.slice(8, 10)}/${date.slice(5, 7)} · ${appointmentTime(appointment)}`
}

/** "21/11/2026 às 10:00". */
export function formatAppointmentDateTime(appointment: Appointment): string {
  const date = appointmentDate(appointment)
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)} às ${appointmentTime(appointment)}`
}

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}

/** Valor de um input datetime-local ("aaaa-mm-ddThh:mm") para o ISO aceito pela API. */
export function toScheduledAt(localValue: string): string {
  return `${localValue}:00-03:00`
}

/** Próxima hora cheia dentro da janela da agenda, no formato do input datetime-local. */
export function defaultStartValue(): string {
  const now = toSaoPauloIsoString(new Date())
  const today = now.slice(0, 10)
  const nextHour = Number(now.slice(11, 13)) + 1
  if (nextHour < AGENDA_OPENS_AT) return `${today}T${formatHour(AGENDA_OPENS_AT)}`
  if (nextHour > AGENDA_LAST_START) return `${addDays(today, 1)}T09:00`
  return `${today}T${formatHour(nextHour)}`
}

/** Erro de validação do horário de início, ou null quando está dentro da janela 07h–22h. */
export function validateStartValue(localValue: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localValue)) return 'Informe a data e o horário.'
  const [hour = 0, minute = 0] = localValue.slice(11).split(':').map(Number)
  const minutes = hour * 60 + minute
  if (minutes < AGENDA_OPENS_AT * 60 || minutes > AGENDA_LAST_START * 60) {
    return `O horário deve ficar entre ${formatHour(AGENDA_OPENS_AT)} e ${formatHour(AGENDA_LAST_START)}.`
  }
  return null
}

/** Agendamentos cancelados não ocupam espaço na grade semanal. */
export function isActiveAppointment(appointment: Appointment): boolean {
  return appointment.status !== 'cancelada'
}

export const SHIFT_KIND_LABEL: Record<ScheduleShiftKind, string> = {
  'acao-externa': 'Ação Externa',
  blip: 'Blip',
  'reuniao-mensal': 'Reunião Mensal',
  espontaneo: 'Espontâneo',
  outros: 'Outros',
}

/** "08:00:00" → "08:00". */
export function shiftTime(value: string): string {
  return value.slice(0, 5)
}

/** Faixa curta do turno: "08h–17h", ou "08:30–17h" quando não é hora cheia. */
export function formatShiftRange(shift: ScheduleShift): string {
  const short = (value: string) => (value.endsWith(':00') ? `${value.slice(0, 2)}h` : value)
  return `${short(shiftTime(shift.startsAt))}–${short(shiftTime(shift.endsAt))}`
}
