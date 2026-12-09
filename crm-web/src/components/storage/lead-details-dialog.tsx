import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import DialogShell from '@/components/agenda/dialog-shell'
import type { Lead } from '@/types/pipeline'
import { buildWhatsAppUrl } from '@/utils/format'
import {
  brokerLabel,
  budgetLabel,
  EMPTY_CELL,
  formatEntryDate,
  paymentLabel,
  purposeLabel,
  stageBadgeClass,
  temperatureBadgeClass,
  temperatureLabel,
  timeframeLabel,
  type StorageLookups,
} from '@/utils/lead-storage'
import { badgeClass, iconButtonClass, whatsAppButtonClass } from './storage-styles'

interface LeadDetailsDialogProps {
  lead: Lead
  lookups: StorageLookups
  onClose: () => void
}

function Item({ term, children, wide = false }: { term: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`flex flex-col gap-0.5 min-w-0${wide ? ' col-span-2' : ''}`}>
      <dt className="font-body text-label-sm text-light-on-surface-variant">{term}</dt>
      <dd className="font-body text-body-sm text-light-on-surface break-words whitespace-pre-line">{children}</dd>
    </div>
  )
}

/**
 * "Lead Completo" (clique na linha ou no olho da planilha). O modelo não tem esta ficha: ela mostra todos os dados
 * cadastrais do lead, somente leitura, com atalhos para o WhatsApp e o Pipeline.
 */
function LeadDetailsDialog({ lead, lookups, onClose }: LeadDetailsDialogProps) {
  const navigate = useNavigate()
  const titleId = `lead-details-${lead.id}`
  const typology = lead.typologyId ? (lookups.typologyNames.get(lead.typologyId) ?? lead.typologyId) : EMPTY_CELL
  const incomeRange = lead.incomeRangeId
    ? (lookups.incomeRangeLabels.get(lead.incomeRangeId) ?? lead.incomeRangeId)
    : EMPTY_CELL

  return (
    <DialogShell
      titleId={titleId}
      icon="person"
      title={lead.name}
      description={`Lead desde ${formatEntryDate(lead.createdAt)} · ${lookups.originNames.get(lead.originId) ?? lead.originId}`}
      isBusy={false}
      onClose={onClose}
      size="lg"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${badgeClass} ${stageBadgeClass(lead.stageId)}`}>
          {lookups.stageNames.get(lead.stageId) ?? lead.stageId}
        </span>
        <span className={`${badgeClass} ${temperatureBadgeClass(lead.temperature)}`}>
          {temperatureLabel(lead.temperature)}
        </span>
        <span className={`${badgeClass} bg-light-surface-container text-light-on-surface font-mono`}>{lead.awareness}</span>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-3 rounded-lg bg-light-surface-container-low/85 border border-light-outline-variant/40">
        <Item term="Telefone principal">
          <span className="font-mono tabular-nums">{lead.primaryPhone}</span>
        </Item>
        <Item term="Telefone secundário">
          <span className="font-mono tabular-nums">{lead.secondaryPhone ?? EMPTY_CELL}</span>
        </Item>
        <Item term="E-mail">{lead.email ?? EMPTY_CELL}</Item>
        <Item term="Corretor">{brokerLabel(lookups, lead.brokerId)}</Item>
        <Item term="Orçamento">{budgetLabel(lead.budgetRange)}</Item>
        <Item term="Entrada (valor)">{lead.downPayment ?? EMPTY_CELL}</Item>
        <Item term="Faixa de renda">{incomeRange}</Item>
        <Item term="Forma de pagamento">{paymentLabel(lead.paymentMethod)}</Item>
        <Item term="Tipologia">{typology}</Item>
        <Item term="Região">{lead.region ?? EMPTY_CELL}</Item>
        <Item term="Finalidade">{purposeLabel(lead.purpose)}</Item>
        <Item term="Prazo">{timeframeLabel(lead.timeframe)}</Item>
        {lead.referredBy && <Item term="Indicado por">{lead.referredBy}</Item>}
        {lead.notes && (
          <Item term="Observações" wide>
            {lead.notes}
          </Item>
        )}
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-light-outline-variant/40">
        <div className="flex items-center gap-2">
          <a
            href={buildWhatsAppUrl(lead.primaryPhone)}
            target="_blank"
            rel="noreferrer"
            className={`${whatsAppButtonClass} w-auto px-3 gap-1.5 font-body text-label-md`}
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">chat</span>
            WhatsApp
          </a>
          <button
            type="button"
            onClick={() => navigate('/pipeline')}
            className={`${iconButtonClass} w-auto px-3 gap-1.5 font-body text-label-md`}
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">view_kanban</span>
            Abrir no Pipeline
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-label-lg text-light-on-surface hover:bg-light-surface-container-low transition-colors"
        >
          Fechar
        </button>
      </div>
    </DialogShell>
  )
}

export default LeadDetailsDialog
