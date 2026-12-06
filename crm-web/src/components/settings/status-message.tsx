export type StatusTone = 'success' | 'error' | 'info'

export interface StatusFeedback {
  tone: StatusTone
  text: string
}

const TONE_CLASS: Record<StatusTone, string> = {
  success: 'text-success',
  error: 'text-light-error',
  info: 'text-light-on-surface-variant',
}

const TONE_ICON: Record<StatusTone, string> = {
  success: 'check_circle',
  error: 'error',
  info: 'info',
}

function StatusMessage({ feedback }: { feedback: StatusFeedback | null }) {
  return (
    <span role="status" aria-live="polite" className="contents">
      {feedback && (
        <span className={`inline-flex items-start gap-1.5 font-body text-body-sm ${TONE_CLASS[feedback.tone]}`}>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            {TONE_ICON[feedback.tone]}
          </span>
          <span>{feedback.text}</span>
        </span>
      )}
    </span>
  )
}

export default StatusMessage
