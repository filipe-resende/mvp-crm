import { useEffect, useState } from 'react'
import { fetchTeams, type Team } from '@/services/team.service'
import type { Broker } from '@/types/pipeline'
import { brokersInTeam, type TeamBrokerFilterValue } from '@/utils/team-filter'

interface TeamBrokerFilterProps {
  idPrefix: string
  value: TeamBrokerFilterValue
  onChange: (value: TeamBrokerFilterValue) => void
  /** Corretores que o usuário vê (a lista do corretor se limita à equipe escolhida). */
  brokers: Broker[]
  labelClassName?: string
  selectClassName?: string
}

const defaultLabelClass =
  'font-body text-label-smr text-light-on-surface-variant inline-flex items-center gap-1'
const defaultSelectClass =
  'w-52 pl-2.5 pr-8 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 font-body text-label-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary'

/**
 * Filtros "Equipe" e "Corretor" do Dashboard e dos Relatórios. Abertos a todos os cargos: todo mundo vê os números de
 * todas as equipes e de todos os corretores (competitividade). Trocar a equipe limpa o corretor que não é dela.
 */
function TeamBrokerFilter({
  idPrefix,
  value,
  onChange,
  brokers,
  labelClassName = defaultLabelClass,
  selectClassName = defaultSelectClass,
}: TeamBrokerFilterProps) {
  const [teams, setTeams] = useState<Team[] | null>(null)
  const teamBrokers = brokersInTeam(brokers, value.teamId)

  useEffect(() => {
    let isCancelled = false
    fetchTeams()
      .then((loaded) => {
        if (!isCancelled) setTeams(loaded)
      })
      .catch(() => {
        if (!isCancelled) setTeams([])
      })
    return () => {
      isCancelled = true
    }
  }, [])

  function handleTeamChange(teamId: string) {
    const keepsBroker = !teamId || brokers.some((broker) => broker.id === value.brokerId && broker.managerId === teamId)
    onChange({ teamId, brokerId: keepsBroker ? value.brokerId : '' })
  }

  return (
    <>
      <span className="inline-flex items-center gap-2">
        <label htmlFor={`${idPrefix}-equipe`} className={labelClassName}>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            groups
          </span>
          <span>Equipe</span>
        </label>
        <select
          id={`${idPrefix}-equipe`}
          value={value.teamId}
          disabled={teams === null}
          onChange={(event) => handleTeamChange(event.target.value)}
          className={selectClassName}
        >
          <option value="">{teams === null ? 'Carregando equipes...' : 'Todas as equipes'}</option>
          {(teams ?? []).map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
      </span>
      <span className="inline-flex items-center gap-2">
        <label htmlFor={`${idPrefix}-corretor`} className={labelClassName}>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            person
          </span>
          <span>Corretor</span>
        </label>
        <select
          id={`${idPrefix}-corretor`}
          value={value.brokerId}
          onChange={(event) => onChange({ ...value, brokerId: event.target.value })}
          className={selectClassName}
        >
          <option value="">Todos os corretores</option>
          {teamBrokers.map((broker) => (
            <option key={broker.id} value={broker.id}>
              {broker.name}
            </option>
          ))}
        </select>
      </span>
    </>
  )
}

export default TeamBrokerFilter
