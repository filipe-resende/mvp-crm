import type { LeadImport, LeadImportSource, LeadImportStatus } from '@/types/lead-import'
import { formatDateTime } from '@/utils/format'

const SOURCE_LABELS: Record<LeadImportSource, { label: string; icon: string }> = {
  planilha: { label: 'Planilha', icon: 'table_view' },
  texto: { label: 'Texto inteligente', icon: 'chat_paste_go' },
  'meta-ads': { label: 'Meta Ads', icon: 'cloud_sync' },
}

const STATUS_STYLES: Record<LeadImportStatus, { label: string; className: string }> = {
  pendente: {
    label: 'Na fila',
    className: 'bg-light-surface-variant text-light-primary',
  },
  processando: {
    label: 'Processando',
    className: 'bg-warning-container text-on-warning-container',
  },
  concluido: {
    label: 'Concluído',
    className: 'bg-success-container text-on-success-container',
  },
  erro: {
    label: 'Falhou',
    className: 'bg-light-error-container text-light-on-error-container',
  },
}

interface ImportHistoryProps {
  imports: LeadImport[]
  isLoading: boolean
  error: string | null
}

function describe(item: LeadImport): string {
  if (item.fileName) return item.fileName
  if (item.content) return item.content.split('\n')[0] ?? ''
  return 'Planilha Google de campanhas'
}

function ImportHistory({ imports, isLoading, error }: ImportHistoryProps) {
  return (
    <section
      aria-labelledby="import-history-title"
      className="p-5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-sm flex flex-col gap-4"
    >
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
          history
        </span>
        <h2 id="import-history-title" className="font-headline text-title-lg text-light-on-surface">
          Importações Recentes
        </h2>
      </div>

      {isLoading && <p className="font-body text-body-sm text-light-on-surface-variant">Carregando histórico...</p>}
      {error && (
        <p role="alert" className="font-body text-body-sm text-light-error">
          {error}
        </p>
      )}
      {!isLoading && !error && imports.length === 0 && (
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Nenhuma importação realizada até o momento.
        </p>
      )}

      {imports.length > 0 && (
        <ul className="flex flex-col divide-y divide-light-outline-variant/30">
          {imports.map((item) => {
            const source = SOURCE_LABELS[item.source]
            const status = STATUS_STYLES[item.status]
            return (
              <li key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-md bg-light-surface-container-low text-light-primary inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      {source.icon}
                    </span>
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-body text-label-lg text-light-on-surface truncate">
                      {source.label} · {describe(item)}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {formatDateTime(item.requestedAt)} · {item.requestedBy}
                      {item.summary &&
                        ` · ${item.summary.created} criados, ${item.summary.duplicated} duplicados, ${item.summary.invalid} inválidos`}
                    </span>
                    {item.source === 'planilha' && item.content && (
                      <span className="font-body text-body-sm text-light-on-surface-variant">{item.content}</span>
                    )}
                  </div>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full font-body text-label-sm shrink-0 ${status.className}`}>
                  {status.label}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default ImportHistory
