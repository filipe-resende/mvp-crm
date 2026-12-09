import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface DialogShellProps {
  titleId: string
  icon: string
  title: string
  description?: string
  isBusy: boolean
  onClose: () => void
  children: ReactNode
  /**
   * `lg` = modais com formulário largo (ex.: Novo Lançamento, max-w-2xl); `xl` = tabelas editáveis (ex.: Parâmetros
   * Caixa, max-w-4xl). Padrão `md` (max-w-lg).
   */
  size?: 'md' | 'lg' | 'xl'
}

const SIZE_CLASS: Record<NonNullable<DialogShellProps['size']>, string> = {
  md: 'max-w-lg rounded-xl',
  lg: 'max-w-2xl rounded-2xl',
  xl: 'max-w-4xl rounded-2xl',
}

/**
 * Moldura de modal: fundo desfocado, cabeçalho com ícone e fechamento por Esc/clique fora. Renderizada no `body`
 * (portal): o `<main>` das páginas tem `z-10` e o menu lateral `z-20`, que ficaria por cima do modal.
 */
function DialogShell({ titleId, icon, title, description, isBusy, onClose, children, size = 'md' }: DialogShellProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isBusy) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isBusy, onClose])

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 bg-light-on-background/45 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isBusy) onClose()
      }}
    >
      <div className={`relative w-full ${SIZE_CLASS[size]} max-h-full overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-2xl p-6 flex flex-col gap-4`}>
        <header className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
                {icon}
              </span>
              <h2 id={titleId} className="font-headline text-headline-md text-light-on-surface text-balance">
                {title}
              </h2>
            </div>
            {description && (
              <p className="font-body text-body-sm text-light-on-surface-variant leading-snug">{description}</p>
            )}
          </div>
          <button
            type="button"
            aria-label="Fechar modal"
            disabled={isBusy}
            onClick={onClose}
            className="w-8 h-8 rounded-md text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface inline-flex items-center justify-center transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export default DialogShell
