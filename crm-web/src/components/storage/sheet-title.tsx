import type { TeamSheetSummary } from '@/types/settings'
import { formatSyncDateTime } from '@/utils/meta-ads'

interface SheetTitleProps {
  sheet: TeamSheetSummary
  /** Quem vê todas as equipes: mostra de que equipe é a planilha. */
  showTeam: boolean
  /** Botão "Excluir leads" (gerência): apaga os leads dela; a planilha continua sendo lida. Sem ele, não há botão. */
  onDeleteLeads?: (sheet: TeamSheetSummary) => void
  /** Leads de alguma planilha sendo apagados: os botões ficam desabilitados ("Excluindo..." no dela). */
  deletingId?: string | null
}

function sheetUrl(sheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/edit`
}

/** Cabeçalho do bloco de uma planilha no Armazenamento: nome (link para o Google), equipe, última leitura e o botão "Excluir leads". */
function SheetTitle({ sheet, showTeam, onDeleteLeads, deletingId = null }: SheetTitleProps) {
  const name = sheet.sheetTitle ?? 'Planilha configurada'
  return (
    <div className="px-4 py-3 border-b border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
        <span className="material-symbols-outlined text-title-lg text-success" aria-hidden="true">table_view</span>
        <h2 className="font-headline text-title-lg font-semibold text-light-on-surface">
          <a
            href={sheetUrl(sheet.sheetId)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-light-primary hover:underline"
            title="Abrir a planilha no Google Sheets"
          >
            {name}
            <span className="material-symbols-outlined text-body-md text-light-primary" aria-hidden="true">open_in_new</span>
          </a>
        </h2>
        <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
          {showTeam ? (sheet.managerId ? `Equipe ${sheet.teamName}` : sheet.teamName) : 'Planilha do Meta Ads'}
          {sheet.lastSyncAt ? ` · última leitura ${formatSyncDateTime(sheet.lastSyncAt)}` : ''}
        </span>
        {sheet.sheetTitle === null && (
          <span className="font-body text-body-sm text-light-on-surface-variant">
            (o nome aparece após a próxima sincronização)
          </span>
        )}
      </div>

      {onDeleteLeads && (
        <button
          type="button"
          onClick={() => onDeleteLeads(sheet)}
          disabled={deletingId !== null}
          title={`Apagar os leads importados da planilha ${name} (ela continua sendo lida)`}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-light-error/50 bg-light-surface-container-lowest text-light-error font-body text-label-md hover:bg-light-error/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            {deletingId === sheet.sheetId ? 'progress_activity' : 'delete'}
          </span>
          <span>{deletingId === sheet.sheetId ? 'Excluindo...' : 'Excluir leads'}</span>
        </button>
      )}
    </div>
  )
}

export default SheetTitle
