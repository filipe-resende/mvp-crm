import type { Broker } from '@/types/pipeline'

/** Filtro de equipe e corretor dos dashboards e relatórios. Texto vazio = todas as equipes / todos os corretores. */
export interface TeamBrokerFilterValue {
  /** Equipe = id da conta do gerente (só quem vê todas as equipes escolhe). */
  teamId: string
  brokerId: string
}

export const EMPTY_TEAM_FILTER: TeamBrokerFilterValue = { teamId: '', brokerId: '' }

/** Corretores da equipe escolhida (todos, sem equipe escolhida). */
export function brokersInTeam(brokers: Broker[], teamId: string): Broker[] {
  return teamId ? brokers.filter((broker) => broker.managerId === teamId) : brokers
}

/** Registro (com corretor e, opcionalmente, equipe do lead) dentro do filtro. */
export function matchesTeamFilter(
  record: { brokerId: string | null; managerId?: string | null },
  filter: TeamBrokerFilterValue,
): boolean {
  return (!filter.teamId || record.managerId === filter.teamId) && (!filter.brokerId || record.brokerId === filter.brokerId)
}

/**
 * Corretores aceitos pelo filtro, para dados que só têm o corretor (fila do dia, contatos, vendas, diário por
 * corretor). `null` = sem restrição.
 */
export function brokerIdsInFilter(brokers: Broker[], filter: TeamBrokerFilterValue): ReadonlySet<string> | null {
  if (filter.brokerId) return new Set([filter.brokerId])
  if (filter.teamId) return new Set(brokersInTeam(brokers, filter.teamId).map((broker) => broker.id))
  return null
}
