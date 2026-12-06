import { useState } from 'react'
import type { InviteCode } from '../../types/settings'
import { formatShortDate } from '../../utils/format'
import { getInviteCodeState, type InviteCodeState } from '../../utils/invite-codes'
import { badgeClass, memberActionClass, surfaceCardClass } from './team-styles'

const STATE_LABEL: Record<InviteCodeState, string> = {
  ativo: 'Ativo',
  esgotado: 'Esgotado',
  revogado: 'Revogado',
}

const STATE_CLASS: Record<InviteCodeState, string> = {
  ativo: 'bg-success-container text-on-success-container',
  esgotado: 'bg-light-error-container text-light-on-error-container',
  revogado: 'bg-light-surface-container text-light-on-surface-variant',
}

interface InviteCodesPanelProps {
  codes: InviteCode[]
  busyId: string | null
  onRevoke: (code: InviteCode) => void
}

function InviteCodesPanel({ codes, busyId, onRevoke }: InviteCodesPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null)

  async function handleCopy(code: InviteCode) {
    try {
      await navigator.clipboard.writeText(code.code)
      setCopiedId(code.id)
    } catch {
      setCopiedId(null)
    }
  }

  if (codes.length === 0) {
    return (
      <p className={`p-6 ${surfaceCardClass} text-center font-body text-body-md text-light-on-surface-variant`}>
        Nenhum código de convite emitido. Use “Gerar Código de Convite” para criar o primeiro.
      </p>
    )
  }

  return (
    <section aria-label="Códigos de convite" className="flex flex-col gap-3">
      {codes.map((code) => {
        const state = getInviteCodeState(code)
        const usagePercent = Math.min(100, Math.round((code.uses / code.maxUses) * 100))
        return (
          <article
            key={code.id}
            className={`p-4 ${surfaceCardClass} flex flex-col lg:flex-row lg:items-center justify-between gap-4`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-md bg-accent text-light-on-surface inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">confirmation_number</span>
              </span>
              <div className="flex flex-col gap-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-mono text-title-md text-light-on-surface font-semibold">{code.code}</h3>
                  <span className={`${badgeClass} ${STATE_CLASS[state]}`}>{STATE_LABEL[state]}</span>
                  {code.isDefault && (
                    <span className={`${badgeClass} bg-light-primary text-light-on-primary`}>Padrão</span>
                  )}
                </div>
                <p className="font-mono text-mono-sm text-light-on-surface-variant">
                  Emitido em {formatShortDate(code.createdAt.slice(0, 10))}
                  {code.revokedAt && ` • Revogado em ${formatShortDate(code.revokedAt.slice(0, 10))}`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 shrink-0">
              <div className="flex flex-col gap-1 min-w-40">
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {code.uses}/{code.maxUses} usos
                </span>
                <div
                  className="h-1.5 rounded-full bg-light-surface-container overflow-hidden"
                  role="progressbar"
                  aria-label={`Utilização do código ${code.code}`}
                  aria-valuemin={0}
                  aria-valuemax={code.maxUses}
                  aria-valuenow={code.uses}
                >
                  <div
                    className={`h-full rounded-full ${state === 'ativo' ? 'bg-success' : 'bg-light-error'}`}
                    style={{ width: `${usagePercent}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={state !== 'ativo'}
                  onClick={() => void handleCopy(code)}
                  className={`${memberActionClass} inline-flex items-center gap-1 bg-light-surface-container text-light-on-surface hover:bg-light-surface-container-high`}
                >
                  <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                    {copiedId === code.id ? 'check' : 'content_copy'}
                  </span>
                  <span>{copiedId === code.id ? 'Copiado' : 'Copiar'}</span>
                </button>
                {code.revokedAt === null && (
                  <button
                    type="button"
                    disabled={busyId === code.id}
                    onClick={() => onRevoke(code)}
                    className={`${memberActionClass} bg-light-error-container text-light-on-error-container hover:opacity-90`}
                  >
                    Revogar
                  </button>
                )}
              </div>
            </div>
          </article>
        )
      })}
    </section>
  )
}

export default InviteCodesPanel
