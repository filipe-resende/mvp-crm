import type { ReactNode } from 'react'

interface FormFieldProps {
  id: string
  label: ReactNode
  error?: string
  hint?: ReactNode
  aside?: ReactNode
  className?: string
  children: ReactNode
}

export function FormField({ id, label, error, hint, aside, className = '', children }: FormFieldProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="font-body text-label-md font-semibold text-light-on-surface">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="font-body text-body-sm text-light-error">
          {error}
        </p>
      ) : (
        hint
      )}
    </div>
  )
}

interface FormSectionProps {
  id: string
  icon: string
  title: string
  aside?: ReactNode
  children: ReactNode
}

export function FormSection({ id, icon, title, aside, children }: FormSectionProps) {
  return (
    <section
      aria-labelledby={id}
      className="p-5 rounded-lg bg-light-surface-container-lowest/80 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-col gap-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-outline-variant/30">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
            {icon}
          </span>
          <h2 id={id} className="font-headline text-title-lg text-light-on-surface">
            {title}
          </h2>
        </div>
        {aside}
      </header>
      {children}
    </section>
  )
}
