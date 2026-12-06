export function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-light-on-surface-variant font-body text-body-md">
      <span className="material-symbols-outlined text-title-lg animate-spin" aria-hidden="true">
        progress_activity
      </span>
      {label}
    </div>
  )
}

export function LoadErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md bg-light-error-container text-light-on-error-container border border-light-error/30"
    >
      <span className="inline-flex items-center gap-2 font-body text-body-md">
        <span className="material-symbols-outlined text-title-md text-light-error" aria-hidden="true">
          error
        </span>
        {message}
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="px-3 py-1.5 rounded-md bg-light-error text-light-on-error font-body text-label-md hover:opacity-90"
      >
        Tentar novamente
      </button>
    </div>
  )
}
