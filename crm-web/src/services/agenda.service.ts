import type {
  Appointment,
  AppointmentStatus,
  NewAppointment,
  NewScheduleShift,
  ScheduleShift,
  Stand,
} from '@/types/agenda'
import type { Broker, Lead } from '@/types/pipeline'
import { apiDelete, apiGet, apiPatch, apiPost } from './api'

export interface AgendaLookups {
  stands: Stand[]
  brokers: Broker[]
  leads: Lead[]
}

export async function fetchAgendaLookups(): Promise<AgendaLookups> {
  const [stands, brokers, leads] = await Promise.all([
    apiGet<Stand[]>('/stands'),
    apiGet<Broker[]>('/brokers'),
    apiGet<Lead[]>('/leads'),
  ])
  return {
    stands,
    brokers: [...brokers].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    leads: [...leads].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
  }
}

export function fetchStands(): Promise<Stand[]> {
  return apiGet<Stand[]>('/stands')
}

/** Agendamentos entre `from` e `to` (datas aaaa-mm-dd, inclusivas), em ordem cronológica. */
export function fetchAppointments(from: string, to: string): Promise<Appointment[]> {
  return apiGet<Appointment[]>('/appointments', { from, to })
}

/** Retornos ainda em aberto (agendados ou confirmados), do mais antigo (atrasado) para o mais recente. */
export function fetchPendingReturns(): Promise<Appointment[]> {
  return apiGet<Appointment[]>('/appointments', { kind: 'retorno', pending: true })
}

export function createAppointment(input: NewAppointment): Promise<Appointment> {
  return apiPost<Appointment>('/appointments', input)
}

export function updateAppointmentStatus(id: string, status: AppointmentStatus): Promise<Appointment> {
  return apiPatch<Appointment>(`/appointments/${id}`, { status })
}

export function deleteAppointment(id: string): Promise<void> {
  return apiDelete<void>(`/appointments/${id}`)
}

/** Turnos de escala entre `from` e `to` (aaaa-mm-dd, inclusivos), por data e hora. */
export function fetchScheduleShifts(from: string, to: string): Promise<ScheduleShift[]> {
  return apiGet<ScheduleShift[]>('/scheduleShifts', { from, to })
}

export function createScheduleShift(input: NewScheduleShift): Promise<ScheduleShift> {
  return apiPost<ScheduleShift>('/scheduleShifts', input)
}

export function deleteScheduleShift(id: string): Promise<void> {
  return apiDelete<void>(`/scheduleShifts/${id}`)
}
