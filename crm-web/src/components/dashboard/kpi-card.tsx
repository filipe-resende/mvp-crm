interface KpiCardProps {
  title: string
  value: string
  caption: string
  icon: string
  iconClassName: string
  iconFilled?: boolean
  valueClassName?: string
}

function KpiCard({
  title,
  value,
  caption,
  icon,
  iconClassName,
  iconFilled = false,
  valueClassName = 'text-light-on-surface',
}: KpiCardProps) {
  return (
    <article className="h-full p-4 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-col justify-between gap-3">
      <header className="flex items-center justify-between gap-1.5 min-w-0">
        <h2 className="font-body text-label-sm uppercase tracking-tight text-light-on-surface-variant min-w-0">
          {title}
        </h2>
        <span
          className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 ${iconClassName}`}
        >
          <span
            className={`material-symbols-outlined text-body-md${iconFilled ? ' icon-filled' : ''}`}
            aria-hidden="true"
          >
            {icon}
          </span>
        </span>
      </header>
      <div className="flex flex-col gap-0.5">
        <p className={`font-headline text-display-lg tabular-nums ${valueClassName}`}>
          {value}
        </p>
        <p className="font-body text-body-sm text-light-on-surface-variant">{caption}</p>
      </div>
    </article>
  )
}

export default KpiCard
