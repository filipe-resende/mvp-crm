import { flushSync } from 'react-dom'

const MOVE_TRANSITION_NAME = 'lead-card-move'

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Atualiza o quadro animando o cartão do lead da posição antiga para a nova (View Transitions). Só o cartão movido
 * recebe um `view-transition-name`, para não capturar todos os cartões. Sem suporte do navegador ou com "reduzir
 * movimento", só aplica a atualização.
 */
export function animateLeadMove(leadId: string, update: () => void): void {
  if (typeof document.startViewTransition !== 'function' || prefersReducedMotion()) {
    update()
    return
  }

  const selector = `[data-lead-id="${CSS.escape(leadId)}"]`
  const find = () => document.querySelector<HTMLElement>(selector)
  const before = find()
  if (before) before.style.viewTransitionName = MOVE_TRANSITION_NAME

  const transition = document.startViewTransition(() => {
    flushSync(update)
    // O cartão é recriado na coluna nova: o nome passa para o elemento novo.
    if (before?.isConnected) before.style.viewTransitionName = ''
    const after = find()
    if (after) after.style.viewTransitionName = MOVE_TRANSITION_NAME
  })
  void transition.finished.finally(() => {
    const current = find()
    if (current) current.style.viewTransitionName = ''
  })
}
