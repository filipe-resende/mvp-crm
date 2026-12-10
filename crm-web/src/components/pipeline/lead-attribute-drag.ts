import type { DragEvent } from 'react'
import type { Awareness, Temperature } from '@/types/pipeline'
import { AWARENESS_LEVELS } from './pipeline-filters'

export const TEMPERATURES: Temperature[] = ['quente', 'morno', 'frio']

/** Atributo do lead que se arrasta e solta no cartão: temperatura ou nível de consciência. */
export type LeadAttribute = { kind: 'temperature'; value: Temperature } | { kind: 'awareness'; value: Awareness }

/** Nível de consciência: o que significa (o cartão mostra só a sigla). */
export const AWARENESS_INFO: Record<Awareness, { label: string; chip: string }> = {
  NC0: { label: 'Inconsciente', chip: 'bg-light-surface-container text-light-on-surface-variant' },
  NC1: { label: 'Consciente do problema', chip: 'bg-light-surface-variant text-light-primary' },
  NC2: { label: 'Consciente da solução', chip: 'bg-light-primary-container/15 text-light-primary' },
  NC3: { label: 'Decidido', chip: 'bg-light-primary text-light-on-primary' },
}

// O valor vai no próprio tipo do arraste: durante o arraste o navegador só expõe os tipos (não os dados), e o cartão
// precisa saber o que destacar antes de soltar. Os tipos chegam em minúsculas.
const DRAG_PREFIX = 'application/x-mvp-lead-'

export function attributeDragType(attribute: LeadAttribute): string {
  return `${DRAG_PREFIX}${attribute.kind}-${attribute.value.toLowerCase()}`
}

/** Atributo sendo arrastado (pelos tipos do arraste), ou null se o arraste não é de atributo do lead. */
export function draggedAttribute(types: readonly string[]): LeadAttribute | null {
  for (const type of types) {
    if (!type.startsWith(DRAG_PREFIX)) continue
    const [kind, value] = type.slice(DRAG_PREFIX.length).split('-')
    const temperature = TEMPERATURES.find((item) => item === value)
    if (kind === 'temperature' && temperature) return { kind, value: temperature }
    const awareness = AWARENESS_LEVELS.find((item) => item.toLowerCase() === value)
    if (kind === 'awareness' && awareness) return { kind, value: awareness }
  }
  return null
}

/** Começa o arraste de um atributo (os botões de Temperatura e Consciência do filtro) para soltar num cartão. */
export function startAttributeDrag(event: DragEvent<HTMLElement>, attribute: LeadAttribute) {
  event.dataTransfer.setData(attributeDragType(attribute), attribute.value)
  event.dataTransfer.effectAllowed = 'copy'
}
