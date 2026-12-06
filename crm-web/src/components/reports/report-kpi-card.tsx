export type KpiTone = 'neutral' | 'success' | 'primary' | 'error' | 'warning'

const NEUTRAL_CARD =
  'bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40'

const CARD_CLASS: Record<KpiTone, string> = {
  neutral: NEUTRAL_CARD,
  success: NEUTRAL_CARD,
  primary: NEUTRAL_CARD,
  error: 'bg-light-error-container/35 border border-light-error/30',
  warning: 'bg-warning-container/40 border border-warning/40',
}

const LABEL_CLASS: Record<KpiTone, string> = {
  neutral: 'text-light-on-surface-variant',
  success: 'text-light-on-surface-variant',
  primary: 'text-light-on-surface-variant',
  error: 'text-light-on-error-container',
  warning: 'text-on-warning-container',
}

const VALUE_CLASS: Record<KpiTone, string> = {
  neutral: 'text-light-on-surface',
  success: 'text-success',
  primary: 'text-light-primary',
  error: 'text-light-error',
  warning: 'text-on-warning-container',
}

interface ReportKpiCardProps {
  label: string
  value: string
  caption: string
  tone?: KpiTone
}

function ReportKpiCard({ label, value, caption, tone = 'neutral' }: ReportKpiCardProps) {
  return (
    <article className={`p-4 rounded-lg shadow-sm flex flex-col justify-between gap-2 ${CARD_CLASS[tone]}`}>
      <span className={`font-body text-label-sm uppercase tracking-wider ${LABEL_CLASS[tone]}`}>{label}</span>
      <span className={`font-headline text-display-lg tabular-nums ${VALUE_CLASS[tone]}`}>{value}</span>
      <span className={`font-body text-body-sm tabular-nums ${LABEL_CLASS[tone]}`}>{caption}</span>
    </article>
  )
}

export default ReportKpiCard
