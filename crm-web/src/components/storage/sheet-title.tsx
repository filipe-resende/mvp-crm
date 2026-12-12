import type { TeamSheetSummary } from '@/types/settings'
import { formatSyncDateTime } from '@/utils/meta-ads'

interface SheetTitleProps {
  /** Planilhas visíveis ao usuário; null enquanto carrega ou se a consulta falhar (o título não aparece). */
  sheets: TeamSheetSummary[] | null
  /** Quem vê todas as equipes: cada planilha com o nome da equipe. */
  showTeam: boolean
  /** X da planilha (gerência): remove a planilha e apaga os leads dela. Sem ele, não há X. */
  onRemove?: (sheet: TeamSheetSummary) => void
  /** Planilha sendo removida (o X fica desabilitado em todas). */
  removingId?: string | null
}

function sheetUrl(sheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/edit`
}

function leadsLabel(count: number): string {
  return count === 1 ? '1 lead' : `${count} leads`
}

/** Planilhas do Meta Ads de onde vêm os leads, acima da tabela do Armazenamento (uma equipe pode ter várias). */
function SheetTitle({ sheets, showTeam, onRemove, removingId = null }: SheetTitleProps) {
  if (!sheets) return null

  if (sheets.length === 0) {
    return (
      <div className="px-4 py-3 border-b border-light-outline-variant/40 flex items-center gap-2 font-body text-body-sm text-light-on-surface-variant">
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">table_view</span>
        <span>Nenhuma planilha do Meta Ads configurada.</span>
      </div>
    )
  }

  return (
    <ul aria-label="Planilhas de origem dos leads" className="px-4 py-3 border-b border-light-outline-variant/40 flex flex-col gap-1.5">
      {sheets.map((sheet) => {
        const name = sheet.sheetTitle ?? 'Planilha configurada'
        return (
          <li key={sheet.sheetId} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-body-md text-light-on-surface">
            <span className="material-symbols-outlined text-title-md text-success" aria-hidden="true">table_view</span>
            <span className="text-light-on-surface-variant">
              {showTeam ? `Planilha da equipe ${sheet.teamName}:` : 'Planilha:'}
            </span>
            <a
              href={sheetUrl(sheet.sheetId)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-headline text-title-md font-semibold text-light-primary hover:underline"
              title="Abrir a planilha no Google Sheets"
            >
              {name}
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">open_in_new</span>
            </a>
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              · {leadsLabel(sheet.leadCount)}
              {sheet.lastSyncAt ? ` · última leitura ${formatSyncDateTime(sheet.lastSyncAt)}` : ''}
            </span>
            {sheet.sheetTitle === null && (
              <span className="font-body text-body-sm text-light-on-surface-variant">
                (o nome aparece após a próxima sincronização)
              </span>
            )}
            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(sheet)}
                disabled={removingId !== null}
                aria-label={`Remover a planilha ${name} e apagar os leads dela`}
                title="Remover a planilha e apagar os leads importados dela"
                className="ml-1 w-6 h-6 rounded inline-flex items-center justify-center text-light-error hover:bg-light-error/10 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {removingId === sheet.sheetId ? 'progress_activity' : 'close'}
                </span>
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export default SheetTitle
