import { useCallback, useEffect, useMemo, useState } from 'react'
import { FIXED_TICKET } from '@/components/dashboard/manager-metrics'
import CalculatorBaseSection from '@/components/demand/calculator-base-section'
import ConversionRatesSection from '@/components/demand/conversion-rates-section'
import IndividualGoalSection from '@/components/demand/individual-goal-section'
import MonthRealizedSection from '@/components/demand/month-realized-section'
import RequiredVolumeSection from '@/components/demand/required-volume-section'
import TeamGoalSection from '@/components/demand/team-goal-section'
import { LoadErrorBanner } from '@/components/settings/load-state'
import StatusMessage, { type StatusFeedback } from '@/components/settings/status-message'
import { fetchDemandData, saveMyGoal, saveTeamGoal } from '@/services/demand.service'
import { getSession, isBrokerUser } from '@/services/session.service'
import type { DemandMetrics } from '@/types/demand'
import {
  calculateDemand,
  currentMonth,
  EMPTY_TARGETS,
  fromDraft,
  parseAmount,
  toDraft,
  type TargetsDraft,
} from '@/utils/demand'
import { DashboardSkeleton } from '@/components/ui/skeleton'

type SavingTarget = 'equipe' | 'individual' | null

function GeracaoDemandaPage() {
  const userId = getSession()?.id ?? null
  const [month, setMonth] = useState(currentMonth)
  const [teamDraft, setTeamDraft] = useState<TargetsDraft>(() => toDraft(EMPTY_TARGETS))
  const [myDraft, setMyDraft] = useState<TargetsDraft>(() => toDraft(EMPTY_TARGETS))
  const [metrics, setMetrics] = useState<DemandMetrics | null>(null)
  const [ticketDraft, setTicketDraft] = useState(String(FIXED_TICKET))
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [saving, setSaving] = useState<SavingTarget>(null)
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null)

  useEffect(() => {
    let isCancelled = false
    fetchDemandData(month, userId)
      .then((data) => {
        if (isCancelled) return
        setTeamDraft(toDraft(data.teamGoal ?? EMPTY_TARGETS))
        setMyDraft(toDraft(data.myGoal ?? EMPTY_TARGETS))
        setMetrics(data.metrics)
        setLoadError(false)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [month, userId, reloadKey])

  const reload = useCallback(() => {
    setLoadError(false)
    setReloadKey((key) => key + 1)
  }, [])

  function changeMonth(value: string) {
    if (!/^\d{4}-\d{2}$/.test(value)) return
    setMetrics(null)
    setFeedback(null)
    setMonth(value)
  }

  async function save(target: Exclude<SavingTarget, null>) {
    setSaving(target)
    setFeedback(null)
    try {
      if (target === 'equipe') {
        const saved = await saveTeamGoal(month, fromDraft(teamDraft))
        setTeamDraft(toDraft(saved))
        setFeedback({ tone: 'success', text: `Meta da equipe de ${month} salva.` })
      } else {
        const saved = await saveMyGoal(month, fromDraft(myDraft))
        setMyDraft(toDraft(saved))
        setFeedback({ tone: 'success', text: `Sua meta individual de ${month} foi salva.` })
      }
    } catch {
      setFeedback({ tone: 'error', text: 'Não foi possível salvar a meta. Tente novamente.' })
    } finally {
      setSaving(null)
    }
  }

  const teamTargets = useMemo(() => fromDraft(teamDraft), [teamDraft])
  const myTargets = useMemo(() => fromDraft(myDraft), [myDraft])
  const ticket = parseAmount(ticketDraft)
  // Alvo da calculadora: meta da equipe quando definida; senão, a individual.
  const source = teamTargets.vgvTarget > 0 ? 'equipe' : 'individual'
  const targetVgv = source === 'equipe' ? teamTargets.vgvTarget : myTargets.vgvTarget
  const plan = useMemo(
    () => (metrics ? calculateDemand(targetVgv, ticket, metrics, month) : null),
    [metrics, targetVgv, ticket, month],
  )
  const teamUnits = ticket > 0 ? Math.ceil(teamTargets.vgvTarget / ticket) : 0

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
              Geração de Demanda — Calculadora de Metas
            </h1>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-light-surface-variant text-light-primary font-body text-label-md">
              Engenharia Reversa
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Planeje o volume de leads, visitas e vendas necessárias com base nas metas da equipe e nas taxas reais do
            funil.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <StatusMessage feedback={feedback} />
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm">
            <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
              calendar_month
            </span>
            <span className="font-body text-label-md text-light-on-surface-variant">Mês de Referência:</span>
            <input
              type="month"
              value={month}
              onChange={(event) => changeMonth(event.target.value)}
              className="border-0 bg-transparent p-0 font-mono text-body-md font-bold text-light-on-surface focus:ring-0 tabular-nums"
            />
          </label>
        </div>
      </header>

      {loadError && (
        <LoadErrorBanner message="Não foi possível carregar as metas e os indicadores do mês." onRetry={reload} />
      )}

      {!metrics || !plan ? (
        !loadError && <DashboardSkeleton label="Carregando metas e indicadores..." kpis={3} />
      ) : (
        <>
          <TeamGoalSection
            month={month}
            draft={teamDraft}
            isSaving={saving === 'equipe'}
            onChange={(field, value) => setTeamDraft((current) => ({ ...current, [field]: value }))}
            onSave={() => void save('equipe')}
            readOnly={isBrokerUser()}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <IndividualGoalSection
              draft={myDraft}
              teamVgv={teamTargets.vgvTarget}
              isSaving={saving === 'individual'}
              onChange={(field, value) => setMyDraft((current) => ({ ...current, [field]: value }))}
              onSave={() => void save('individual')}
            />
            <MonthRealizedSection month={month} metrics={metrics} teamTargets={teamTargets} teamUnits={teamUnits} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            <CalculatorBaseSection
              plan={plan}
              source={source}
              ticketDraft={ticketDraft}
              ticket={ticket}
              onTicketChange={setTicketDraft}
            />
            <ConversionRatesSection metrics={metrics} />
          </div>

          <RequiredVolumeSection plan={plan} month={month} />
        </>
      )}
    </main>
  )
}

export default GeracaoDemandaPage
