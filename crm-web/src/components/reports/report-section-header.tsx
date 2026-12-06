import type { ReactNode } from 'react'
import { csvButtonClass, pdfButtonClass } from './report-styles'

interface ReportSectionHeaderProps {
  title: string
  subtitle: string
  children?: ReactNode
}

export function ReportSectionHeader({ title, subtitle, children }: ReportSectionHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="font-headline text-headline-md text-light-on-surface">{title}</h2>
        <p className="font-body text-body-sm text-light-on-surface-variant">{subtitle}</p>
      </div>
      {children && <div className="flex items-center gap-2 shrink-0 print:hidden">{children}</div>}
    </div>
  )
}

export function CsvButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={csvButtonClass}>
      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">table_view</span>
      <span>CSV</span>
    </button>
  )
}

export function PdfButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={pdfButtonClass}>
      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">picture_as_pdf</span>
      <span>{label}</span>
    </button>
  )
}
