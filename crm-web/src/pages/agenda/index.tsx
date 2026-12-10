import { useCallback, useEffect, useMemo, useState } from 'react'
import AppointmentDetailsDialog from '@/components/agenda/appointment-details-dialog'
import AppointmentDialog from '@/components/agenda/appointment-dialog'
import { filterSelectClass, KIND_DOT_CLASS } from '@/components/agenda/agenda-styles'
import MonthlyList from '@/components/agenda/monthly-list'
import ScheduleShiftDetailsDialog from '@/components/agenda/schedule-shift-details-dialog'
import ScheduleShiftDialog from '@/components/agenda/schedule-shift-dialog'
import WeeklyGrid from '@/components/agenda/weekly-grid'
import { LoadErrorBanner } from '@/components/settings/load-state'
import StatusMessage, { type StatusFeedback } from '@/components/settings/status-message'
import {
  fetchAgendaLookups,
  fetchAppointments,
  fetchScheduleShifts,
  type AgendaLookups,
} from '@/services/agenda.service'
import { getAccess, isBrokerUser, seesAllTeams } from '@/services/session.service'
import type { AgendaView, Appointment, AppointmentKind, ScheduleShift } from '@/types/agenda'
import {
  addDays,
  addMonths,
  appointmentDate,
  formatMonthYear,
  formatWeekLabel,
  isActiveAppointment,
  KIND_LABEL,
  monthRange,
  todayIsoDate,
  weekDays,
} from '@/utils/agenda'
import { AgendaSkeleton } from '@/components/ui/skeleton'
import { formatShortDate } from '@/utils/format'

const ALL = 'all'

const navButtonClass =
  'w-8 h-8 rounded-full bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-variant inline-flex items-center justify-center transition-colors'

function viewButtonClass(isActive: boolean): string {
  return `px-3.5 py-1 rounded-full font-body text-label-md transition-colors ${
    isActive
      ? 'bg-light-primary text-light-on-primary shadow-sm'
      : 'text-light-on-surface-variant hover:text-light-on-surface'
  }`
}

function AgendaPage() {
  const today = todayIsoDate()
  const [view, setView] = useState<AgendaView>('semanal')
  const [refDate, setRefDate] = useState(today)
  // Corretor: a agenda é só dele (a API já filtra); sem o filtro e sem o nome do corretor nos compromissos.
  const isBrokerView = isBrokerUser()
  const myBrokerId = getAccess()?.brokerId ?? null
  const [brokerFilter, setBrokerFilter] = useState(ALL)
  const [standFilter, setStandFilter] = useState(ALL)
  const [lookups, setLookups] = useState<AgendaLookups | null>(null)
  const [appointments, setAppointments] = useState<Appointment[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [isCreating, setIsCreating] = useState(false)
  const [selected, setSelected] = useState<Appointment | null>(null)
  // Turnos de escala (só a gerência adiciona; o corretor vê os dele na grade).
  const [shifts, setShifts] = useState<ScheduleShift[]>([])
  const [isCreatingShift, setIsCreatingShift] = useState(false)
  const [selectedShift, setSelectedShift] = useState<ScheduleShift | null>(null)
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null)

  const days = useMemo(() => weekDays(refDate), [refDate])
  const [from, to] = useMemo<[string, string]>(
    () => (view === 'semanal' ? [days[0] ?? refDate, days[6] ?? refDate] : monthRange(refDate)),
    [view, days, refDate],
  )

  useEffect(() => {
    let isCancelled = false
    fetchAgendaLookups()
      .then((loaded) => {
        if (!isCancelled) setLookups(loaded)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [reloadKey])

  useEffect(() => {
    let isCancelled = false
    fetchAppointments(from, to)
      .then((loaded) => {
        if (isCancelled) return
        setAppointments(loaded)
        setLoadError(false)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [from, to, reloadKey])

  // A escala não bloqueia a agenda: se falhar, a grade abre sem a faixa de turnos.
  useEffect(() => {
    let isCancelled = false
    fetchScheduleShifts(from, to)
      .then((loaded) => {
        if (!isCancelled) setShifts(loaded)
      })
      .catch(() => {
        if (!isCancelled) setShifts([])
      })
    return () => {
      isCancelled = true
    }
  }, [from, to, reloadKey])

  const reload = useCallback(() => {
    setLoadError(false)
    setReloadKey((key) => key + 1)
  }, [])

  const closeCreate = useCallback(() => setIsCreating(false), [])
  const closeDetails = useCallback(() => setSelected(null), [])
  const closeCreateShift = useCallback(() => setIsCreatingShift(false), [])
  const closeShiftDetails = useCallback(() => setSelectedShift(null), [])

  const standNames = useMemo(
    () => new Map((lookups?.stands ?? []).map((stand) => [stand.id, stand.name])),
    [lookups],
  )
  const brokerNames = useMemo(
    () => new Map((lookups?.brokers ?? []).map((broker) => [broker.id, broker.name])),
    [lookups],
  )
  const brokerShortNames = useMemo(
    () => new Map((lookups?.brokers ?? []).map((broker) => [broker.id, broker.shortName])),
    [lookups],
  )

  const filtered = useMemo(
    () =>
      (appointments ?? []).filter(
        (item) =>
          (brokerFilter === ALL || item.brokerId === brokerFilter) &&
          (standFilter === ALL || item.standId === standFilter),
      ),
    [appointments, brokerFilter, standFilter],
  )

  const filteredShifts = useMemo(
    () => shifts.filter((shift) => brokerFilter === ALL || shift.brokerId === brokerFilter),
    [shifts, brokerFilter],
  )

  function handleShiftCreated(created: ScheduleShift) {
    setIsCreatingShift(false)
    setFeedback({
      tone: 'success',
      text: `Turno de ${brokerNames.get(created.brokerId) ?? 'corretor'} adicionado em ${formatShortDate(created.date)}.`,
    })
    setView('semanal')
    setRefDate(created.date)
    setShifts((current) => [...current, created])
  }

  function handleShiftDeleted(id: string) {
    setShifts((current) => current.filter((shift) => shift.id !== id))
    setSelectedShift(null)
    setFeedback({ tone: 'success', text: 'Turno removido da escala.' })
  }

  function navigate(direction: -1 | 1) {
    setRefDate((current) => (view === 'semanal' ? addDays(current, 7 * direction) : addMonths(current, direction)))
  }

  function handleCreated(created: Appointment) {
    setIsCreating(false)
    setFeedback({ tone: 'success', text: `Agendamento "${created.title}" criado.` })
    setRefDate(appointmentDate(created))
    reload()
  }

  function handleUpdated(updated: Appointment) {
    setAppointments((current) => current?.map((item) => (item.id === updated.id ? updated : item)) ?? null)
    setSelected(updated)
  }

  function handleDeleted(id: string) {
    setAppointments((current) => current?.filter((item) => item.id !== id) ?? null)
    setSelected(null)
    setFeedback({ tone: 'success', text: 'Agendamento excluído.' })
  }

  const isLoading = !lookups || !appointments

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
              Agenda Comercial — Stands &amp; Visitas
            </h1>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-light-surface-variant text-light-primary font-body text-label-md">
              07h às 22h ·{' '}
              {isBrokerView
                ? `Stands ${(lookups?.stands ?? []).map((stand) => stand.name.replace(/^Stand\s+/i, '')).join(', ')}`
                : 'Visão Consolidada da Equipe'}
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {isBrokerView
              ? 'Grade horária semanal com seleção de stands, vinculação a leads e alertas com som.'
              : 'Grade horária semanal de todos os corretores com filtro por stand, responsável e alertas de visita.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!isBrokerView && (
            <select
              aria-label="Filtrar por Corretor"
              value={brokerFilter}
              onChange={(event) => setBrokerFilter(event.target.value)}
              className={filterSelectClass}
            >
              <option value={ALL}>Todos os Corretores</option>
              {lookups?.brokers.map((broker) => (
                <option key={broker.id} value={broker.id}>{broker.name}</option>
              ))}
            </select>
          )}
          <select
            aria-label="Selecionar Stand"
            value={standFilter}
            onChange={(event) => setStandFilter(event.target.value)}
            className={filterSelectClass}
          >
            <option value={ALL}>Todos os Stands</option>
            {lookups?.stands.map((stand) => (
              <option key={stand.id} value={stand.id}>{stand.name}</option>
            ))}
          </select>
          {!isBrokerView && (
            <button
              type="button"
              disabled={!lookups}
              onClick={() => {
                setFeedback(null)
                setIsCreatingShift(true)
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 text-light-on-surface hover:bg-light-surface-container-low transition-colors shadow-sm disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                event_upcoming
              </span>
              <span className="font-body text-label-lg">Novo Turno de Escala</span>
            </button>
          )}
          <button
            type="button"
            disabled={!lookups}
            onClick={() => {
              setFeedback(null)
              setIsCreating(true)
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors shadow-sm disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>
            <span className="font-body text-label-lg">Novo Agendamento</span>
          </button>
        </div>
      </header>

      <section
        aria-label="Controles da agenda"
        className="px-4 py-3 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-sm flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              aria-label={view === 'semanal' ? 'Semana anterior' : 'Mês anterior'}
              onClick={() => navigate(-1)}
              className={navButtonClass}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">chevron_left</span>
            </button>
            <span className="font-headline text-title-md text-light-on-surface px-2 min-w-[11rem] text-center">
              {view === 'semanal' ? formatWeekLabel(refDate) : formatMonthYear(refDate)}
            </span>
            <button
              type="button"
              aria-label={view === 'semanal' ? 'Próxima semana' : 'Próximo mês'}
              onClick={() => navigate(1)}
              className={navButtonClass}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">chevron_right</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setRefDate(today)}
            className="px-3 py-1 rounded-full bg-light-surface-variant text-light-primary border border-light-primary/25 font-body text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors"
          >
            Hoje
          </button>
          <StatusMessage feedback={feedback} />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ul aria-label="Legenda dos tipos" className="hidden md:flex items-center gap-3">
            {(Object.keys(KIND_LABEL) as AppointmentKind[]).map((kind) => (
              <li key={kind} className="inline-flex items-center gap-1.5 font-body text-label-sm text-light-on-surface-variant">
                <span className={`w-2.5 h-2.5 rounded-full ${KIND_DOT_CLASS[kind]}`} aria-hidden="true" />
                {KIND_LABEL[kind].replace('Agendar ', '')}
              </li>
            ))}
          </ul>
          <div className="inline-flex items-center p-1 rounded-full bg-light-surface-container border border-light-outline-variant/40">
            <button
              type="button"
              aria-pressed={view === 'semanal'}
              onClick={() => setView('semanal')}
              className={viewButtonClass(view === 'semanal')}
            >
              Semanal (Grade 07h–22h)
            </button>
            <button
              type="button"
              aria-pressed={view === 'mensal'}
              onClick={() => setView('mensal')}
              className={viewButtonClass(view === 'mensal')}
            >
              Lista Mensal
            </button>
          </div>
        </div>
      </section>

      {loadError ? (
        <LoadErrorBanner message="Não foi possível carregar a agenda." onRetry={reload} />
      ) : isLoading ? (
        <AgendaSkeleton />
      ) : view === 'semanal' ? (
        <WeeklyGrid
          days={days}
          today={today}
          appointments={filtered.filter(isActiveAppointment)}
          standNames={standNames}
          brokerShortNames={brokerShortNames}
          onSelect={setSelected}
          shifts={filteredShifts}
          onSelectShift={setSelectedShift}
          hideBroker={isBrokerView}
        />
      ) : (
        <MonthlyList
          monthDate={refDate}
          appointments={filtered}
          standNames={standNames}
          brokerNames={brokerNames}
          onSelect={setSelected}
          hideBroker={isBrokerView}
        />
      )}

      {isCreating && lookups && (
        <AppointmentDialog
          stands={lookups.stands}
          brokers={lookups.brokers}
          // Corretor agenda só os leads dele (os encaminhados a outros ficam de fora).
          leads={isBrokerView ? lookups.leads.filter((lead) => lead.brokerId === myBrokerId) : lookups.leads}
          isBrokerView={isBrokerView}
          onClose={closeCreate}
          onCreated={handleCreated}
        />
      )}

      {isCreatingShift && lookups && (
        <ScheduleShiftDialog
          // Gerente escala só a própria equipe; quem vê todas as equipes escolhe qualquer corretor.
          brokers={
            seesAllTeams()
              ? lookups.brokers
              : lookups.brokers.filter((broker) => broker.managerId && broker.managerId === getAccess()?.teamId)
          }
          initialDate={refDate}
          onClose={closeCreateShift}
          onCreated={handleShiftCreated}
        />
      )}

      {selectedShift && (
        <ScheduleShiftDetailsDialog
          shift={selectedShift}
          brokerName={brokerNames.get(selectedShift.brokerId) ?? selectedShift.brokerId}
          canDelete={!isBrokerView}
          onClose={closeShiftDetails}
          onDeleted={handleShiftDeleted}
        />
      )}

      {selected && (
        <AppointmentDetailsDialog
          appointment={selected}
          standName={standNames.get(selected.standId) ?? selected.standId}
          brokerName={
            isBrokerView
              ? undefined
              : selected.brokerId
                ? (brokerNames.get(selected.brokerId) ?? selected.brokerId)
                : null
          }
          onClose={closeDetails}
          onUpdated={handleUpdated}
          onDeleted={handleDeleted}
        />
      )}
    </main>
  )
}

export default AgendaPage
