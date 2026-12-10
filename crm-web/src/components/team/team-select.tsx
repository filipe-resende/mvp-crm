import { useEffect, useState } from 'react'
import { apiGet } from '@/services/api'
import type { UserAccount } from '@/types/settings'

interface TeamSelectProps {
  id: string
  value: string
  onChange: (managerId: string) => void
  className: string
  /** Texto da opção vazia (padrão: "Escolha a equipe (gerente)..."). */
  emptyLabel?: string
  disabled?: boolean
}

/**
 * Campo "Equipe" (o gerente dono da equipe) para quem vê todas as equipes, nas ações que pertencem a uma equipe:
 * planilha do Meta Ads e cadastro de corretor. Vazio = nenhuma escolhida.
 */
function TeamSelect({ id, value, onChange, className, disabled = false, emptyLabel }: TeamSelectProps) {
  const [managers, setManagers] = useState<UserAccount[] | null>(null)

  useEffect(() => {
    let isCancelled = false
    apiGet<UserAccount[]>('/accounts', { role: 'gerente', status: 'ativo' })
      .then((accounts) => {
        if (!isCancelled) setManagers([...accounts].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')))
      })
      .catch(() => {
        if (!isCancelled) setManagers([])
      })
    return () => {
      isCancelled = true
    }
  }, [])

  return (
    <select
      id={id}
      value={value}
      disabled={disabled || managers === null}
      onChange={(event) => onChange(event.target.value)}
      className={className}
    >
      <option value="">{managers === null ? 'Carregando equipes...' : (emptyLabel ?? 'Escolha a equipe (gerente)...')}</option>
      {(managers ?? []).map((manager) => (
        <option key={manager.id} value={manager.id}>
          {manager.name}
        </option>
      ))}
    </select>
  )
}

export default TeamSelect
