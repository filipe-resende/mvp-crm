export const reportCardClass =
  'p-5 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-col gap-4'

export const filterCardClass =
  'p-4 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm'

export const headerButtonClass =
  'inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-light-surface-container-lowest/85 border border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-container-low font-body text-label-md shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed'

export const headerPrimaryButtonClass =
  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary hover:opacity-90 font-body text-label-md shadow-sm transition-opacity disabled:opacity-60 disabled:cursor-not-allowed'

export const csvButtonClass =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-container-low font-body text-label-sm shrink-0'

export const pdfButtonClass =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary hover:opacity-90 font-body text-label-sm whitespace-nowrap shrink-0'

export const listButtonPrimaryClass =
  'shrink-0 px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-sm hover:opacity-90 print:hidden'

export const listButtonSecondaryClass =
  'shrink-0 px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface font-body text-label-sm hover:bg-light-surface-variant print:hidden'

export const tableWrapperClass =
  'overflow-x-auto rounded-md border border-light-outline-variant/50 bg-light-surface-container-lowest/60'

export const tableHeadRowClass =
  'border-b border-light-outline-variant/50 bg-light-surface-container-low/80 text-light-on-surface-variant font-body text-label-md'

export const tableBodyClass = 'divide-y divide-light-outline-variant/40 font-body text-body-sm tabular-nums'

export const selectClass =
  'rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest px-3 py-1.5 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary'

export function periodPillClass(isActive: boolean): string {
  return `px-2.5 py-1 rounded-full font-body text-label-md ${
    isActive
      ? 'bg-light-primary text-light-on-primary'
      : 'bg-light-surface-container text-light-on-surface-variant hover:bg-light-surface-variant'
  }`
}

export function sectionPillClass(isActive: boolean): string {
  return `px-3 py-1.5 rounded-md font-body text-label-md ${
    isActive
      ? 'bg-light-primary text-light-on-primary shadow-sm'
      : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-variant'
  }`
}
