import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '@/services/api'
import { seesAllTeams } from '@/services/session.service'
import { discardReceivedSheet, fetchReceivedSheets, linkReceivedSheet } from '@/services/settings.service'
import type { ReceivedSheet, ReceivedSheets } from '@/types/settings'
import { formatSyncDateTime } from '@/utils/meta-ads'
import { cardClass, panelClass, primaryButtonClass, secondaryButtonClass } from '@/components/settings/settings-styles'
import StatusMessage, { type StatusFeedback } from '@/components/settings/status-message'

interface ReceivedSheetsCardProps {
  /** Uma planilha foi adicionada a uma equipe (o Armazenamento recarrega as planilhas e os leads). */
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
 * Planilhas que chegaram só por compartilhamento com a service account: o CRM adiciona sozinho a do gerente (mesmo
 * e-mail do login) à equipe dele; as outras esperam aqui ser adicionadas ou descartadas. O gerente adiciona à própria
 * equipe; quem vê todas as equipes (regional, diretor, superadmin) adiciona para todas: os leads ficam com ele, sem
 * equipe, e ele encaminha no Pipeline para um gerente ou corretor. Adicionar não tira as planilhas que a equipe já tem.
 */
function ReceivedSheetsCard({ onLinked }: ReceivedSheetsCardProps) {
  const isAllTeams = seesAllTeams()

  const [data, setData] = useState<ReceivedSheets | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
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
    setBusyId(sheet.id)
    setFeedback(null)
    try {
      const linked = isAllTeams ? await linkReceivedSheet(sheet.id, undefined, true) : await linkReceivedSheet(sheet.id)
      const teamLabel = linked.teamName ? ` de ${linked.teamName}` : ''
      setFeedback({
        tone: 'success',
        text: isAllTeams
          ? `"${linked.title}" foi adicionada para todas as equipes: os leads ficam com você, sem equipe, para encaminhar no Pipeline a um gerente ou corretor. A importação começa em instantes.`
          : `"${linked.title}" foi adicionada à equipe${teamLabel}. A importação começa em instantes.`,
      })
      reload()
      onLinked?.()
    } catch (error) {
      setFeedback({ tone: 'error', text: errorText(error, 'Não foi possível adicionar a planilha. Tente novamente.') })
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
            Compartilhe a planilha com{' '}
            <span className="font-mono text-label-md text-light-on-surface">
              {data?.serviceAccountEmail ?? 'o e-mail da service account'}
            </span>{' '}
            (Leitor) pelo e-mail do seu login: ela entra sozinha em até 1 minuto.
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
          <h3 className="font-body text-title-md text-light-on-surface">Esperando para adicionar</h3>
          {data.pending.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant">Nenhuma planilha esperando para adicionar.</p>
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
                    <button
                      type="button"
                      onClick={() => void handleLink(sheet)}
                      disabled={busyId !== null}
                      className={primaryButtonClass}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">link</span>
                      <span>{isAllTeams ? 'Adicionar para todas as equipes' : 'Adicionar à minha equipe'}</span>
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
          <h3 className="font-body text-title-md text-light-on-surface">Adicionadas nos últimos 7 dias</h3>
          <ul className="flex flex-col gap-1">
            {data.recentlyLinked.map((sheet) => (
              <li key={sheet.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-body-sm text-light-on-surface">
                <span className="material-symbols-outlined text-body-md text-success" aria-hidden="true">check_circle</span>
                <span className="font-semibold">{sheet.title}</span>
                <span className="text-light-on-surface-variant">
                  {sheet.managerId ? `→ equipe ${sheet.teamName ?? sheet.managerId}` : '→ todas as equipes (regional)'}
                  {sheet.automatic ? ' (adicionada sozinha)' : ''}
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
