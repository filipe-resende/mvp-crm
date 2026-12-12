import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '@/services/api'
import { seesAllTeams } from '@/services/session.service'
import { discardReceivedSheet, fetchReceivedSheets, linkReceivedSheet } from '@/services/settings.service'
import type { ReceivedSheet, ReceivedSheets, UserAccount } from '@/types/settings'
import { formatSyncDateTime } from '@/utils/meta-ads'
import { cardClass, panelClass, primaryButtonClass, secondaryButtonClass } from './settings-styles'
import StatusMessage, { type StatusFeedback } from './status-message'

interface ReceivedSheetsCardProps {
  /** Contas da tela de configurações: as de gerente ativo são as equipes que quem vê todas pode escolher. */
  accounts: UserAccount[]
  /** Uma planilha virou a planilha de uma equipe (a configuração do Meta Ads mudou). */
  onLinked?: () => void
}

function sheetUrl(id: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`
}

function sharedBy(sheet: ReceivedSheet): string {
  if (!sheet.sharedByEmail) return 'Quem compartilhou: não informado pelo Google'
  return sheet.sharedByName ? `Compartilhada por ${sheet.sharedByName} (${sheet.sharedByEmail})` : `Compartilhada por ${sheet.sharedByEmail}`
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiError && error.detail ? error.detail : fallback
}

/**
 * Planilhas que chegaram só por compartilhamento com a service account: o CRM liga sozinha a do gerente (mesmo e-mail
 * do login) cuja equipe não tem planilha; as outras esperam aqui a escolha da equipe ou o descarte.
 */
function ReceivedSheetsCard({ accounts, onLinked }: ReceivedSheetsCardProps) {
  const isAllTeams = seesAllTeams()
  const teams = accounts
    .filter((account) => account.role === 'gerente' && account.status === 'ativo')
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

  const [data, setData] = useState<ReceivedSheets | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [chosenTeam, setChosenTeam] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null)

  useEffect(() => {
    let isCancelled = false
    fetchReceivedSheets()
      .then((loaded) => {
        if (isCancelled) return
        setData(loaded)
        setLoadFailed(false)
      })
      .catch(() => {
        if (!isCancelled) setLoadFailed(true)
      })
    return () => {
      isCancelled = true
    }
  }, [reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])

  async function handleLink(sheet: ReceivedSheet) {
    const team = isAllTeams ? (chosenTeam[sheet.id] ?? sheet.managerId ?? '') : undefined
    if (isAllTeams && !team) {
      setFeedback({ tone: 'error', text: `Escolha a equipe para "${sheet.title}".` })
      return
    }
    setBusyId(sheet.id)
    setFeedback(null)
    try {
      const linked = await linkReceivedSheet(sheet.id, team)
      const teamLabel = linked.teamName ? ` de ${linked.teamName}` : ''
      setFeedback({
        tone: 'success',
        text: `"${linked.title}" agora é a planilha da equipe${teamLabel}. A importação começa em instantes.`,
      })
      reload()
      onLinked?.()
    } catch (error) {
      setFeedback({ tone: 'error', text: errorText(error, 'Não foi possível usar a planilha. Tente novamente.') })
    } finally {
      setBusyId(null)
    }
  }

  async function handleDiscard(sheet: ReceivedSheet) {
    setBusyId(sheet.id)
    setFeedback(null)
    try {
      await discardReceivedSheet(sheet.id)
      setFeedback({ tone: 'info', text: `"${sheet.title}" foi descartada.` })
      reload()
    } catch (error) {
      setFeedback({ tone: 'error', text: errorText(error, 'Não foi possível descartar. Tente novamente.') })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section aria-labelledby="received-sheets-title" className={`${cardClass} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">inbox</span>
            <h2 id="received-sheets-title" className="font-headline text-headline-md text-light-on-surface">
              Planilhas Recebidas por Compartilhamento
            </h2>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-pretty max-w-3xl">
            Sem colar link: compartilhe a planilha de leads com{' '}
            <span className="font-mono text-label-md text-light-on-surface">
              {data?.serviceAccountEmail ?? 'o e-mail da service account'}
            </span>{' '}
            (permissão de Leitor), usando a conta Google com o mesmo e-mail do login no CRM. Em até 1 minuto ela vira a
            planilha da equipe, se a equipe ainda não tiver uma. Nos outros casos ela espera aqui a escolha da equipe.
          </p>
        </div>
        <button type="button" onClick={reload} className={secondaryButtonClass}>
          <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">refresh</span>
          <span>Atualizar</span>
        </button>
      </div>

      {loadFailed && (
        <p role="alert" className="font-body text-body-sm text-light-error">
          Não foi possível carregar as planilhas recebidas.
        </p>
      )}

      {data?.checkMessage && (
        <p role="alert" className={`${panelClass} p-3 flex items-start gap-2 font-body text-body-sm text-light-error`}>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">error</span>
          <span>{data.checkMessage}</span>
        </p>
      )}

      {data && !data.serviceAccountEmail && (
        <p className="font-body text-body-sm text-light-on-surface-variant">
          A chave da service account não está instalada no servidor: a verificação das planilhas compartilhadas está parada.
        </p>
      )}

      <StatusMessage feedback={feedback} />

      {data && (
        <div className="flex flex-col gap-2">
          <h3 className="font-body text-title-md text-light-on-surface">Esperando a equipe</h3>
          {data.pending.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant">Nenhuma planilha esperando a equipe.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {data.pending.map((sheet) => (
                <li key={sheet.id} className={`${panelClass} p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3`}>
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <a
                      href={sheetUrl(sheet.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-body text-title-sm font-semibold text-light-primary hover:underline"
                    >
                      {sheet.title}
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">open_in_new</span>
                    </a>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {sharedBy(sheet)} · recebida {formatSyncDateTime(sheet.receivedAt)}
                    </span>
                    {sheet.note && <span className="font-body text-body-sm text-light-on-surface">{sheet.note}</span>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isAllTeams && (
                      <select
                        aria-label={`Equipe para ${sheet.title}`}
                        value={chosenTeam[sheet.id] ?? sheet.managerId ?? ''}
                        onChange={(event) => setChosenTeam((current) => ({ ...current, [sheet.id]: event.target.value }))}
                        className="py-1.5 rounded-md border-light-outline-variant/60 bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                      >
                        <option value="">Escolha a equipe</option>
                        {teams.map((team) => (
                          <option key={team.id} value={team.id}>
                            {team.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleLink(sheet)}
                      disabled={busyId !== null}
                      className={primaryButtonClass}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">link</span>
                      <span>{isAllTeams ? 'Usar na equipe' : 'Usar na minha equipe'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDiscard(sheet)}
                      disabled={busyId !== null}
                      className={secondaryButtonClass}
                    >
                      <span>Descartar</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {data && data.recentlyLinked.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-body text-title-md text-light-on-surface">Ligadas nos últimos 7 dias</h3>
          <ul className="flex flex-col gap-1">
            {data.recentlyLinked.map((sheet) => (
              <li key={sheet.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-body-sm text-light-on-surface">
                <span className="material-symbols-outlined text-body-md text-success" aria-hidden="true">check_circle</span>
                <span className="font-semibold">{sheet.title}</span>
                <span className="text-light-on-surface-variant">
                  → equipe {sheet.teamName ?? sheet.managerId}
                  {sheet.automatic ? ' (ligada sozinha)' : ''}
                  {sheet.resolvedAt ? ` · ${formatSyncDateTime(sheet.resolvedAt)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

export default ReceivedSheetsCard
