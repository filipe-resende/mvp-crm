import type { UserAccount } from '@/types/settings'
import type { BrokerStats } from '@/types/team'
import { getInitials } from '@/utils/format'
import { formatMemberContact } from '@/utils/team'
import {
  avatarBaseClass,
  badgeClass,
  currentMemberCardClass,
  memberActionClass,
  memberCardClass,
  ROLE_AVATAR_CLASS,
  ROLE_BADGE_CLASS,
  ROLE_LABEL,
} from './team-styles'

interface MemberCardProps {
  account: UserAccount
  stats: Omit<BrokerStats, 'id'>
  isCurrentUser: boolean
  isBusy: boolean
  onToggleSuspension: (account: UserAccount) => void
  onDelete: (account: UserAccount) => void
  /** Nome do gerente responsável (corretores); ausente quando não há gerente ou ele não é visível. */
  managerName?: string
  /** Gerente e acima suspendem e excluem; o corretor só vê. */
  canManage: boolean
}

function StatValue({ label, value, highlightClass }: { label: string; value: number; highlightClass: string }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-light-on-surface-variant">{label}</span>
      <strong className={value > 0 ? highlightClass : 'text-light-on-surface'}>{value}</strong>
    </div>
  )
}

function MemberCard({
  account,
  stats,
  isCurrentUser,
  isBusy,
  onToggleSuspension,
  onDelete,
  managerName,
  canManage,
}: MemberCardProps) {
  const isSuspended = account.status === 'suspenso'
  const avatarClass = isCurrentUser ? 'bg-light-primary text-light-on-primary' : ROLE_AVATAR_CLASS[account.role]

  return (
    <article className={isCurrentUser ? currentMemberCardClass : memberCardClass}>
      <div className="flex items-center gap-3.5 min-w-0">
        <span
          className={`${avatarBaseClass} ${avatarClass} ${isSuspended ? 'opacity-60' : ''}`}
          aria-hidden="true"
        >
          {getInitials(account.name)}
        </span>
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-body text-title-md text-light-on-surface break-words">
              {account.name}
              {isCurrentUser && <span className="text-light-primary font-semibold"> (Você)</span>}
            </h3>
            <span className={`${badgeClass} ${ROLE_BADGE_CLASS[account.role]}`}>{ROLE_LABEL[account.role] ?? account.role}</span>
            {managerName && (
              <span className={`${badgeClass} bg-light-surface-variant text-light-primary`}>Gerente: {managerName}</span>
            )}
          </div>
          <p className="font-mono text-mono-sm text-light-on-surface-variant break-all">{formatMemberContact(account)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 shrink-0">
        <div className="flex items-center gap-4 font-mono text-mono-sm tabular-nums">
          <StatValue label="Leads Ativos" value={stats.activeLeads} highlightClass="text-light-on-surface" />
          <StatValue label="Quentes" value={stats.hotLeads} highlightClass="text-light-error" />
          <StatValue label="Fechamentos" value={stats.closings} highlightClass="text-success" />
        </div>
        {isSuspended ? (
          <span className="px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-body text-label-sm">
            Acesso Suspenso
          </span>
        ) : (
          <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-body text-label-sm">
            Acesso Ativo
          </span>
        )}
        {canManage && !isCurrentUser && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onToggleSuspension(account)}
              className={
                isSuspended
                  ? `${memberActionClass} bg-success text-on-success hover:opacity-90`
                  : `${memberActionClass} bg-light-surface-container text-light-on-surface hover:bg-light-surface-container-high`
              }
            >
              {isSuspended ? 'Reativar' : 'Suspender'}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onDelete(account)}
              className={`${memberActionClass} bg-light-error-container text-light-on-error-container hover:opacity-90`}
            >
              Excluir
            </button>
          </div>
        )}
      </div>
    </article>
  )
}

export default MemberCard
