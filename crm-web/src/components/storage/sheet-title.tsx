import type { TeamSheetSummary } from '@/types/settings'
import { formatSyncDateTime } from '@/utils/meta-ads'

interface SheetTitleProps {
  /** Planilhas visíveis ao usuário; null enquanto carrega ou se a consulta falhar (o título não aparece). */
  sheets: TeamSheetSummary[] | null
  /** Quem vê todas as equipes: uma linha por equipe, com o nome do gerente. */
  showTeam: boolean
}

function sheetUrl(sheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/edit`
}

/** Nome da planilha do Meta Ads de onde vêm os leads, acima da tabela do Armazenamento (uma por equipe). */
function SheetTitle({ sheets, showTeam }: SheetTitleProps) {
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
    <div className="px-4 py-3 border-b border-light-outline-variant/40 flex flex-col gap-1.5">
      {sheets.map((sheet) => (
        <h2 key={sheet.managerId} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-body-md text-light-on-surface">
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
            {sheet.sheetTitle ?? 'Planilha configurada'}
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">open_in_new</span>
          </a>
          {sheet.sheetTitle === null && (
            <span className="font-body text-body-sm text-light-on-surface-variant">
              (o nome aparece após a próxima sincronização)
            </span>
          )}
          {sheet.lastSyncAt && (
            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              · última leitura {formatSyncDateTime(sheet.lastSyncAt)}
            </span>
          )}
        </h2>
      ))}
    </div>
  )
}

export default SheetTitle
