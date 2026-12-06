export const inputClass =
  'w-full px-3.5 py-2.5 rounded-md bg-light-surface-container-low border font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60'

export const selectClass =
  'w-full px-3 py-2.5 rounded-md bg-light-surface-container-low border font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60'

export function borderClass(hasError: boolean): string {
  return hasError ? 'border-light-error' : 'border-light-outline-variant/60'
}
