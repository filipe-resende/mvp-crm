import { useOutletContext } from 'react-router'
import type { DashboardData } from '@/services/dashboard.service'
import type { DateRange } from '@/types/date-range'
import type { TeamBrokerFilterValue } from '@/utils/team-filter'

export interface DashboardContextValue {
  data: DashboardData
  period: DateRange
  setPeriod: (period: DateRange) => void
  /** Equipe e corretor escolhidos pela gerência (vazios na visão do corretor). `data.daily` já vem filtrado. */
  filter: TeamBrokerFilterValue
  setFilter: (filter: TeamBrokerFilterValue) => void
}

/** Dados, período e filtro de equipe/corretor compartilhados entre as abas do dashboard (rotas filhas de `/dashboard`). */
export function useDashboardContext(): DashboardContextValue {
  return useOutletContext<DashboardContextValue>()
}
