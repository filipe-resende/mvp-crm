import { useOutletContext } from 'react-router'
import type { DashboardData } from '../../services/dashboard.service'
import type { DateRange } from '../../types/date-range'

export interface DashboardContextValue {
  data: DashboardData
  period: DateRange
  setPeriod: (period: DateRange) => void
}

/** Dados e período compartilhados entre as abas do dashboard (rotas filhas de `/dashboard`). */
export function useDashboardContext(): DashboardContextValue {
  return useOutletContext<DashboardContextValue>()
}
