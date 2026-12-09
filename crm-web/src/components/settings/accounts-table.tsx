import { useState } from 'react'
import { ROLE_LABEL } from '@/components/team/team-styles'
import {
  requestPasswordReset,
  updateAccountStatus,
} from '@/services/settings.service'
import type { AccountStatus, UserAccount } from '@/types/settings'
import { formatShortDate, getInitials } from '@/utils/format'
import { cardClass } from './settings-styles'
import StatusMessage, { type StatusFeedback } from './status-message'

const STATUS_LABEL: Record<AccountStatus, string> = {
  pendente: 'Pendente Aprovação',
  ativo: 'Ativo',
  suspenso: 'Suspenso',
  reprovado: 'Reprovado',
}

const STATUS_CLASS: Record<AccountStatus, string> = {
  pendente: 'bg-warning-container text-on-warning-container',
  ativo: 'bg-success-container text-on-success-container',
  suspenso: 'bg-light-surface-container text-light-on-surface-variant',
  reprovado: 'bg-light-error-container text-light-on-error-container',
}

const resetButtonClass =
  'min-w-[124px] px-2.5 py-1 rounded-sm bg-light-surface-container-low border border-light-outline-variant/60 text-light-on-surface text-label-sm hover:bg-light-surface-variant/60 disabled:opacity-60'

function formatContact(account: UserAccount): string {
  if (!account.phone && !account.creci) return 'Sem telefone'
  return [account.phone, account.creci && `CRECI: ${account.creci}`].filter(Boolean).join(' • ')
}

interface AccountsTableProps {
  accounts: UserAccount[]
  currentUserId: string
  onAccountChange: (account: UserAccount) => void
}

function AccountsTable({ accounts, currentUserId, onAccountChange }: AccountsTableProps) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null)
  const pendingCount = accounts.filter((account) => account.status === 'pendente').length

  async function runAction(
    account: UserAccount,
    action: () => Promise<UserAccount>,
    successText: string,
  ) {
    setBusyId(account.id)
    setFeedback(null)
    try {
      onAccountChange(await action())
      setFeedback({ tone: 'success', text: successText })
    } catch {
      setFeedback({ tone: 'error', text: `Não foi possível atualizar a conta de ${account.name}.` })
    } finally {
      setBusyId(null)
    }
  }

  function handleStatus(account: UserAccount, status: AccountStatus) {
    if (status === 'reprovado' && !window.confirm(`Reprovar o cadastro de ${account.name}?`)) return
    const verb = status === 'ativo' ? 'aprovada' : 'reprovada'
    void runAction(account, () => updateAccountStatus(account.id, status), `Conta de ${account.name} ${verb}.`)
  }

  function handleReset(account: UserAccount) {
    void runAction(
      account,
      () => requestPasswordReset(account.id),
      `Redefinição de senha solicitada para ${account.name}. O usuário receberá uma senha temporária.`,
    )
  }

  return (
    <section className={`${cardClass} flex flex-col gap-4`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-headline text-headline-md text-light-on-surface">Contas de Usuário do Sistema</h2>
          {pendingCount > 0 && (
            <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-body text-label-sm">
              {pendingCount} Pendente(s)
            </span>
          )}
        </div>
        <span className="font-body text-label-md text-light-on-surface-variant tabular-nums">
          Total de {accounts.length} conta(s) registrada(s)
        </span>
      </div>

      <StatusMessage feedback={feedback} />

      <div className="overflow-x-auto rounded-md border border-light-outline-variant/50 bg-light-surface-container-lowest/60">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-light-outline-variant/50 bg-light-surface-container-low/80 text-light-on-surface-variant font-body text-label-md">
              <th className="py-2.5 px-3 font-semibold">Usuário</th>
              <th className="py-2.5 px-3 font-semibold">Papel</th>
              <th className="py-2.5 px-3 font-semibold">Status</th>
              <th className="py-2.5 px-3 font-semibold">Telefone / CRECI</th>
              <th className="py-2.5 px-3 font-semibold">Cadastro</th>
              <th className="py-2.5 px-3 font-semibold text-right">Ações de Gerente</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant/40 font-body text-body-sm">
            {accounts.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 px-3 text-center text-light-on-surface-variant">
                  Nenhuma conta registrada.
                </td>
              </tr>
            )}
            {accounts.map((account) => {
              const isPending = account.status === 'pendente'
              const isCurrentUser = account.userId === currentUserId
              const isBusy = busyId === account.id
              const rowClass = isPending
                ? 'bg-warning-container/20'
                : isCurrentUser
                  ? 'bg-light-primary-container/10'
                  : ''
              const avatarClass = isPending
                ? 'bg-warning-container text-on-warning-container'
                : isCurrentUser
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-variant text-light-primary'

              return (
                <tr key={account.id} className={rowClass}>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-8 h-8 rounded-full ${avatarClass} font-headline text-label-md inline-flex items-center justify-center shrink-0`}
                        aria-hidden="true"
                      >
                        {getInitials(account.name)}
                      </span>
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-light-on-surface">{account.name}</span>
                          {isCurrentUser && (
                            <span className="px-1.5 py-0.5 rounded-sm bg-light-primary text-light-on-primary text-label-sm">
                              Você
                            </span>
                          )}
                        </div>
                        {account.email && (
                          <span className="text-light-on-surface-variant">{account.email}</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-light-on-surface-variant">{ROLE_LABEL[account.role] ?? account.role}</td>
                  <td className="py-2.5 px-3">
                    <span className={`px-2 py-0.5 rounded-full ${STATUS_CLASS[account.status]} text-label-sm whitespace-nowrap`}>
                      {STATUS_LABEL[account.status]}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 tabular-nums text-light-on-surface-variant">{formatContact(account)}</td>
                  <td className="py-2.5 px-3 tabular-nums text-light-on-surface-variant">
                    {formatShortDate(account.createdAt.slice(0, 10))}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {account.status !== 'ativo' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatus(account, 'ativo')}
                          className="px-2.5 py-1 rounded-sm bg-success text-on-success text-label-sm hover:opacity-90 disabled:opacity-60"
                        >
                          Aprovar
                        </button>
                      )}
                      {isPending && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatus(account, 'reprovado')}
                          className="px-2.5 py-1 rounded-sm bg-light-error-container text-light-on-error-container text-label-sm hover:opacity-90 disabled:opacity-60"
                        >
                          Reprovar
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReset(account)}
                        className={resetButtonClass}
                      >
                        Redefinir Senha
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default AccountsTable
