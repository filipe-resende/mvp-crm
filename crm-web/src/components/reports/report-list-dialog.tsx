import { useEffect } from 'react'
import type { ReportTableRow } from '../../utils/reports'
import { tableBodyClass, tableHeadRowClass, tableWrapperClass } from './report-styles'

export interface ReportListContent {
  title: string
  subtitle?: string
  columns: string[]
  rows: ReportTableRow[]
}

interface ReportListDialogProps {
  content: ReportListContent
  onClose: () => void
}

function ReportListDialog({ content, onClose }: ReportListDialogProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-list-title"
      className="fixed inset-0 z-50 bg-light-on-background/35 backdrop-blur-sm flex items-center justify-center p-4 print:hidden"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-4xl max-h-full overflow-hidden p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/50 shadow-xl flex flex-col gap-4">
        <header className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="report-list-title" className="font-headline text-headline-md text-light-on-surface">
              {content.title}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {content.subtitle ?? `${content.rows.length} registro(s)`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar lista"
            onClick={onClose}
            className="w-8 h-8 rounded-full text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface inline-flex items-center justify-center transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </button>
        </header>

        {content.rows.length === 0 ? (
          <p className="py-8 text-center font-body text-body-md text-light-on-surface-variant">
            Nenhum registro encontrado.
          </p>
        ) : (
          <div className={`${tableWrapperClass} overflow-y-auto`}>
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0">
                <tr className={tableHeadRowClass}>
                  {content.columns.map((column) => (
                    <th key={column} className="py-2.5 px-3 font-semibold">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={tableBodyClass}>
                {content.rows.map((row) => (
                  <tr key={row.id}>
                    {row.cells.map((cell, index) => (
                      <td
                        key={content.columns[index] ?? index}
                        className={`py-2 px-3 ${index === 0 ? 'font-medium text-light-on-surface' : ''}`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export default ReportListDialog
