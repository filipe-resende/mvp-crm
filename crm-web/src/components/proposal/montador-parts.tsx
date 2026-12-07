import type { ReactNode } from 'react'
import type { ProposalTable } from '@/types/proposal'
import { TABLE_SELECTOR } from '@/utils/proposal'
import { glassPanelClass } from './proposal-styles'

export function RequiredMark() {
  return <span className="text-light-error">*</span>
}

/** Seção numerada do montador ("1 Empreendimento, Unidade & Cliente"...). */
export function MontadorSection({
  number,
  titleId,
  title,
  description,
  children,
}: {
  number: number
  titleId: string
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={titleId} className={`p-5 ${glassPanelClass} flex flex-col gap-5`}>
      <div className="flex flex-col gap-1 pb-3 border-b border-light-outline-variant/40">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-md bg-light-primary text-light-on-primary font-headline text-label-md font-bold inline-flex items-center justify-center">
            {number}
          </span>
          <h2 id={titleId} className="font-headline text-title-lg text-light-on-surface">{title}</h2>
        </div>
        {description && <p className="font-body text-body-sm text-light-on-surface-variant pl-9">{description}</p>}
      </div>
      {children}
    </section>
  )
}

/** Os 3 cartões de seleção da tabela de pagamento principal. */
export function TableSelector({ value, onChange }: { value: ProposalTable; onChange: (table: ProposalTable) => void }) {
  const tables = Object.keys(TABLE_SELECTOR) as ProposalTable[]
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3" role="radiogroup" aria-label="Tabela de pagamento principal">
      {tables.map((table) => {
        const isSelected = table === value
        const { title, description } = TABLE_SELECTOR[table]
        return (
          <button
            key={table}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onChange(table)}
            className={`text-left p-4 rounded-lg flex items-start justify-between gap-2 transition-colors border ${
              isSelected
                ? 'bg-light-primary text-light-on-primary shadow-sm border-light-primary'
                : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant/60 hover:bg-light-surface-variant/50'
            }`}
          >
            <div className="flex flex-col gap-0.5">
              <span className="font-headline text-title-md">{title}</span>
              <span className={`font-body text-body-sm ${isSelected ? 'opacity-90' : 'text-light-on-surface-variant'}`}>
                {description}
              </span>
            </div>
            <span
              className={`material-symbols-outlined text-title-lg shrink-0 ${isSelected ? 'icon-filled' : 'text-light-outline'}`}
              aria-hidden="true"
            >
              {isSelected ? 'check_circle' : 'radio_button_unchecked'}
            </span>
          </button>
        )
      })}
    </div>
  )
}
