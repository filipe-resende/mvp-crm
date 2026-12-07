import type { Proposal } from '@/types/proposal'
import {
  formatMoney,
  formatProposalDate,
  hasDiscount,
  ITBI_BONUS_LABEL,
  STATUS_LABEL,
  TABLE_CARD_LABEL,
  unitLabel,
} from '@/utils/proposal'
import {
  cardClass,
  footerDangerButtonClass,
  footerIconButtonClass,
  STATUS_BADGE_CLASS,
  statusBadgeBaseClass,
} from './proposal-styles'

interface ProposalCardProps {
  proposal: Proposal
  brokerName: string
  isBusy: boolean
  onView: (proposal: Proposal) => void
  onEdit: (proposal: Proposal) => void
  onDelete: (proposal: Proposal) => void
}

/** Cartão de proposta, reproduzindo o modelo `gerencia/proposta_comercial`. */
function ProposalCard({ proposal, brokerName, isBusy, onView, onEdit, onDelete }: ProposalCardProps) {
  const discount = hasDiscount(proposal)
  const unit = unitLabel(proposal)

  return (
    <article className={cardClass}>
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex flex-col gap-0.5">
            <span className="font-mono text-label-sm uppercase tracking-wider text-light-on-surface-variant">
              {TABLE_CARD_LABEL[proposal.table]}
            </span>
            <h2 className="font-headline text-title-md font-bold text-light-on-surface truncate">{proposal.developmentName}</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant truncate" title={unit}>
              {unit}
            </p>
          </div>
          <span className={`${statusBadgeBaseClass} ${STATUS_BADGE_CLASS[proposal.status]}`}>
            {STATUS_LABEL[proposal.status]}
          </span>
        </div>

        <div className="p-3 rounded-lg bg-light-surface-container-low/85 border border-light-outline-variant/40 flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 font-body text-label-lg font-semibold text-light-on-surface">
            <span className="material-symbols-outlined text-body-md text-light-on-surface-variant" aria-hidden="true">person</span>
            <span className="truncate">{proposal.clientName}</span>
          </div>
          {proposal.clientPhone && (
            <div className="flex items-center gap-1.5 font-mono text-label-sm text-light-on-surface-variant tabular-nums">
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">call</span>
              <span>{proposal.clientPhone}</span>
            </div>
          )}
          {proposal.leadId && (
            <button
              type="button"
              onClick={() => onView(proposal)}
              className="inline-flex items-center gap-0.5 font-body text-label-sm font-semibold text-light-primary hover:underline w-fit"
            >
              <span>Ver Ficha do Lead</span>
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">chevron_right</span>
            </button>
          )}
          <div className="pt-1.5 mt-0.5 border-t border-light-outline-variant/40 flex items-center justify-between gap-2 font-body text-label-sm">
            <span className="text-light-on-surface-variant shrink-0">Criado por:</span>
            <span className="font-semibold text-light-on-surface truncate">{brokerName}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between gap-2">
          {discount && proposal.listPrice !== null ? (
            <span className="font-mono text-label-sm text-light-on-surface-variant line-through tabular-nums">
              De {formatMoney(proposal.listPrice)}
            </span>
          ) : (
            <span className="font-body text-label-sm text-light-on-surface-variant">Valor de Venda</span>
          )}
          <span className="font-headline text-title-md font-bold text-light-primary tabular-nums">
            {formatMoney(proposal.salePrice)}
          </span>
        </div>

        {proposal.itbiBonus && (
          <div className="px-2.5 py-1.5 rounded-md bg-warning-container/45 border border-warning/40 text-on-warning-container flex items-center gap-1.5 font-body text-label-sm font-medium">
            <span className="material-symbols-outlined text-body-sm shrink-0" aria-hidden="true">sell</span>
            <span>{ITBI_BONUS_LABEL}</span>
          </div>
        )}

        <div className="pt-2.5 border-t border-light-outline-variant/40 flex items-center justify-between gap-2 text-light-on-surface-variant">
          <span className="inline-flex items-center gap-1 font-body text-label-sm tabular-nums">
            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">calendar_today</span>
            <span>{formatProposalDate(proposal.createdAt)}</span>
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={`Visualizar proposta de ${proposal.clientName}`}
              onClick={() => onView(proposal)}
              className={footerIconButtonClass}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">visibility</span>
            </button>
            <button
              type="button"
              aria-label={`Editar proposta de ${proposal.clientName}`}
              disabled={isBusy}
              onClick={() => onEdit(proposal)}
              className={footerIconButtonClass}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">edit_square</span>
            </button>
            <button
              type="button"
              aria-label={`Excluir proposta de ${proposal.clientName}`}
              disabled={isBusy}
              onClick={() => onDelete(proposal)}
              className={footerDangerButtonClass}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">delete</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}

export default ProposalCard
