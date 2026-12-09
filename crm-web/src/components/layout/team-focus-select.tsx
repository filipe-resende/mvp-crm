import { useEffect, useState } from 'react'
import { apiGet } from '@/services/api'
import { getTeamFocus, setTeamFocus } from '@/services/session.service'
import type { UserAccount } from '@/types/settings'

/**
 * "Equipe" no menu lateral, para gerente regional, diretor e superadmin: escolhe a equipe (gerente) em que as telas
 * operam. "Todas as equipes" mostra os dados de todos; roleta e planilha pedem uma equipe.
 */
function TeamFocusSelect() {
  const [managers, setManagers] = useState<UserAccount[]>([])
  const [focus, setFocus] = useState(getTeamFocus)

  useEffect(() => {
    let isCancelled = false
    // managerId explícito (vazio) para o filtro de equipe não ser aplicado: a lista precisa de todos os gerentes.
    apiGet<UserAccount[]>('/accounts', { role: 'gerente', status: 'ativo', managerId: undefined })
      .then((accounts) => {
        if (!isCancelled) setManagers(accounts)
      })
      .catch(() => {
        if (!isCancelled) setManagers([])
      })
    return () => {
      isCancelled = true
    }
  }, [])

  function handleChange(value: string) {
    const managerId = value || null
    setFocus(managerId)
    setTeamFocus(managerId)
  }

  return (
    <label className="flex flex-col gap-1">
      <span className="font-body text-label-sm uppercase tracking-wide text-light-on-surface-variant">Equipe</span>
      <select
        value={focus ?? ''}
        onChange={(event) => handleChange(event.target.value)}
        className="w-full px-2.5 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 font-body text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/40"
      >
        <option value="">Todas as equipes</option>
        {managers.map((manager) => (
          <option key={manager.id} value={manager.id}>
            {manager.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export default TeamFocusSelect
