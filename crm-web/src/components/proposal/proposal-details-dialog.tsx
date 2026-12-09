import { useEffect, useState, type ReactNode } from 'react'
import DialogShell from '@/components/agenda/dialog-shell'
import { TEMPERATURE_OPTIONS } from '@/components/lead/lead-form'
import { fetchLead, updateProposalStatus } from '@/services/proposal.service'
import type { Lead, Stage } from '@/types/pipeline'
import type { Proposal, ProposalStatus } from '@/types/proposal'
import { buildWhatsAppUrl } from '@/utils/format'
import {
  formatMoney,
  formatProposalDate,
  hasDiscount,
  ITBI_BONUS_LABEL,
  STATUS_LABEL,
  STATUS_OPTIONS,
  TABLE_LABEL,
} from '@/utils/proposal'
import { STATUS_BADGE_CLASS, statusBadgeBaseClass } from './proposal-styles'

interface ProposalDetailsDialogProps {
  proposal: Proposal
  brokerName: string
  stages: Stage[]
  onClose: () => void
  onUpdated: (proposal: Proposal) => void
}

const termClass = 'font-body text-label-sm text-light-on-surface-variant'
const valueClass = 'font-body text-body-sm text-light-on-surface'

function Item({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <dt className={termClass}>{term}</dt>
      <dd className={`${valueClass} break-words`}>{children}</dd>
    </div>
  )
}

/** Detalhes da proposta (olho do cartão) com troca de status e a ficha do lead vinculado. */
function ProposalDetailsDialog({ proposal, brokerName, stages, onClose, onUpdated }: ProposalDetailsDialogProps) {
  const [lead, setLead] = useState<Lead | null>(null)
  const [leadError, setLeadError] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)

  useEffect(() => {
    if (!proposal.leadId) return
    let isCancelled = false
    fetchLead(proposal.leadId)
      .then((loaded) => {
        if (!isCancelled) setLead(loaded)
      })
      .catch(() => {
        if (!isCancelled) setLeadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [proposal.leadId])

  async function handleStatus(status: ProposalStatus) {
    setIsSaving(true)
    setStatusError(null)
    try {
      onUpdated(await updateProposalStatus(proposal.id, status))
    } catch {
      setStatusError('Não foi possível alterar o status. Tente novamente.')
    } finally {
      setIsSaving(false)
    }
  }

  const stageName = lead ? stages.find((stage) => stage.id === lead.stageId)?.name ?? '—' : null
  const temperature = lead ? TEMPERATURE_OPTIONS.find((option) => option.value === lead.temperature)?.label : null

  return (
    <DialogShell
      titleId="modal-proposta-title"
      icon="description"
      title={proposal.developmentName}
      description={`${TABLE_LABEL[proposal.table]} · ${proposal.unit}`}
      isBusy={isSaving}
      onClose={onClose}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={`${statusBadgeBaseClass} ${STATUS_BADGE_CLASS[proposal.status]}`}>
          {STATUS_LABEL[proposal.status]}
        </span>
        <label className="inline-flex items-center gap-2">
          <span className={termClass}>Alterar status:</span>
          <select
            value={proposal.status}
            disabled={isSaving}
            onChange={(event) => void handleStatus(event.target.value as ProposalStatus)}
            className="py-1.5 pr-8 rounded-md border-light-outline-variant/60 bg-light-surface-container-low font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary"
          >
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>{STATUS_LABEL[status]}</option>
            ))}
          </select>
        </label>
      </div>
      {statusError && <p role="alert" className="font-body text-body-sm text-light-error">{statusError}</p>}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-3 rounded-lg bg-light-surface-container-low/85 border border-light-outline-variant/40">
        <Item term="Valor de venda">
          <span className="font-headline font-bold text-light-primary tabular-nums">{formatMoney(proposal.salePrice)}</span>
        </Item>
        <Item term="Valor de tabela">
          {proposal.listPrice !== null ? (
            <span className={hasDiscount(proposal) ? 'line-through tabular-nums' : 'tabular-nums'}>
              {formatMoney(proposal.listPrice)}
            </span>
          ) : (
            '—'
          )}
        </Item>
        <Item term="Tipologia">{proposal.typology ?? '—'}</Item>
        <Item term="Vagas de garagem">{proposal.parkingSpaces ?? '—'}</Item>
        <Item term="Bonificação">{proposal.itbiBonus ? ITBI_BONUS_LABEL : '—'}</Item>
        <Item term="Simulação">
          {proposal.simulation
            ? `${proposal.scenarios.length} cenário(s) · ${proposal.imageCount} imagem(ns)`
            : 'Sem simulação (abra no montador para simular)'}
        </Item>
        <Item term="Criado por">{brokerName}</Item>
        <Item term="Criada em">{formatProposalDate(proposal.createdAt)}</Item>
        <Item term="Atualizada em">{formatProposalDate(proposal.updatedAt)}</Item>
        {proposal.notes && (
          <div className="col-span-2">
            <Item term="Observações">{proposal.notes}</Item>
          </div>
        )}
      </dl>

      <section aria-label="Cliente" className="flex flex-col gap-2">
        <h3 className="inline-flex items-center gap-1.5 font-body text-label-lg font-semibold text-light-on-surface">
          <span className="material-symbols-outlined text-body-md text-light-on-surface-variant" aria-hidden="true">person</span>
          {proposal.leadId ? 'Ficha do Lead' : 'Cliente'}
        </h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Item term="Nome">{proposal.clientName}</Item>
          <Item term="Telefone">
            {proposal.clientPhone ? (
              <a
                href={buildWhatsAppUrl(proposal.clientPhone)}
                target="_blank"
                rel="noreferrer"
                className="font-mono tabular-nums text-light-primary hover:underline"
              >
                {proposal.clientPhone}
              </a>
            ) : (
              '—'
            )}
          </Item>
          {proposal.leadId && lead && (
            <>
              <Item term="Etapa no funil">{stageName}</Item>
              <Item term="Temperatura">{temperature ?? lead.temperature}</Item>
              <Item term="E-mail">{lead.email ?? '—'}</Item>
              <Item term="Lead desde">{formatProposalDate(lead.createdAt)}</Item>
            </>
          )}
        </dl>
        {proposal.leadId && !lead && !leadError && (
          <p className="font-body text-body-sm text-light-on-surface-variant">Carregando ficha do lead...</p>
        )}
        {leadError && (
          <p role="alert" className="font-body text-body-sm text-light-error">Não foi possível carregar a ficha do lead.</p>
        )}
      </section>

      <div className="flex justify-end pt-3 border-t border-light-outline-variant/40">
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="px-4 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/70 font-body text-label-lg text-light-on-surface hover:bg-light-surface-container-low transition-colors"
        >
          Fechar
        </button>
      </div>
    </DialogShell>
  )
}

export default ProposalDetailsDialog
