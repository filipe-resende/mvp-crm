interface ExportButtonProps {
  onClick: () => void
  disabled?: boolean
}

function ExportButton({ onClick, disabled }: ExportButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-accent text-light-on-surface font-body text-label-md shadow-sm hover:opacity-90 transition-opacity shrink-0 disabled:opacity-50"
    >
      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
        download
      </span>
      <span>Exportar Mês</span>
    </button>
  )
}

export default ExportButton
