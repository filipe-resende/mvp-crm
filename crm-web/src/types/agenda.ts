export type AppointmentKind = 'visita' | 'proposta' | 'stand' | 'retorno'

export type AppointmentStatus = 'agendada' | 'confirmada' | 'realizada' | 'nao-compareceu' | 'cancelada'

/** Alertas sonoros em minutos antes do início (0 = na hora exata). */
export type AlertMinutes = 60 | 30 | 5 | 0

export type AgendaView = 'semanal' | 'mensal'

export interface Stand {
  id: string
  name: string
}

export interface Appointment {
  id: string
  title: string
  kind: AppointmentKind
  status: AppointmentStatus
  standId: string
  leadId: string
  leadName: string
  leadPhone: string
  brokerId: string | null
  /** ISO com o fuso de Brasília, ex.: 2026-12-06T10:00:00-03:00. */
  scheduledAt: string
  durationMinutes: number
  notes: string | null
  alertMinutes: AlertMinutes[]
  createdAt: string
}

export interface NewAppointment {
  title: string
  kind: AppointmentKind
  standId: string
  leadId: string
  /** null = usa o corretor do lead. */
  brokerId: string | null
  scheduledAt: string
  notes: string | null
  alertMinutes: AlertMinutes[]
}
