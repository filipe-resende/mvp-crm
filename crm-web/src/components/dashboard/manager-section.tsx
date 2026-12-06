import type { ReactNode } from 'react'

interface ManagerSectionProps {
  title: string
  subtitle: string
  icon?: string
  aside?: ReactNode
  /** Classes do header quando há conteúdo à direita (ex.: badges, selects). */
  headerClassName?: string
  children: ReactNode
}

function ManagerSection({ title, subtitle, icon, aside, headerClassName, children }: ManagerSectionProps) {
  const heading = (
    <div className="flex flex-col gap-0.5">
      <h2 className="font-headline text-title-lg text-light-on-surface">{title}</h2>
      <p className="font-body text-body-sm text-light-on-surface-variant">{subtitle}</p>
    </div>
  )

  return (
    <section
      aria-label={title}
      className="p-5 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-col gap-4"
    >
      <header
        className={`pb-3 border-b border-light-outline-variant/30 ${headerClassName ?? 'flex flex-wrap items-start justify-between gap-2'}`}
      >
        {icon ? (
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-md bg-light-primary/10 text-light-primary inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {icon}
              </span>
            </span>
            {heading}
          </div>
        ) : (
          heading
        )}
        {aside}
      </header>
      {children}
    </section>
  )
}

export default ManagerSection
