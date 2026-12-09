import type { UserAccount } from '@/types/settings'
import { getInitials } from '@/utils/format'
import { formatMemberContact } from '@/utils/team'
import { avatarBaseClass, badgeClass, pendingCardClass, ROLE_LABEL } from './team-styles'

interface PendingMemberCardProps {
  account: UserAccount
  isBusy: boolean
  onApprove: (account: UserAccount) => void
  onReject: (account: UserAccount) => void
}

const actionClass =
  'inline-flex items-center gap-1 px-3.5 py-1.5 rounded-md font-body text-label-md hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed'

function PendingMemberCard({ account, isBusy, onApprove, onReject }: PendingMemberCardProps) {
  return (
    <article className={pendingCardClass}>
      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
        <span className={`${avatarBaseClass} bg-warning-container text-on-warning-container`} aria-hidden="true">
          {getInitials(account.name)}
        </span>
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`${badgeClass} bg-warning-container text-on-warning-container`}>
              Aguardando Aprovação do Gerente • Pendente
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-body text-title-md text-light-on-surface break-words">{account.name}</h3>
            <span className={`${badgeClass} bg-light-surface-container text-light-on-surface-variant`}>
              {ROLE_LABEL[account.role] ?? account.role}
            </span>
          </div>
          <p className="font-mono text-mono-sm text-light-on-surface-variant break-all">{formatMemberContact(account)}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onApprove(account)}
          className={`${actionClass} bg-success text-on-success`}
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">check</span>
          <span>Aprovar Cadastro</span>
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onReject(account)}
          className={`${actionClass} bg-light-error-container text-light-on-error-container`}
        >
          <span>Reprovar</span>
        </button>
      </div>
    </article>
  )
}

export default PendingMemberCard
