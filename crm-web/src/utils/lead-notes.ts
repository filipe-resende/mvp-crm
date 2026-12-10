/** Observação escrita ao mover o lead de etapa (gravada nas notas por `appendMoveNote`). */
export interface MoveNote {
  from: string
  to: string
  /** dd/mm/aaaa */
  date: string
  /** HH:mm; null nas observações gravadas antes de a hora ser registrada. */
  time: string | null
  /** Vazio quando o lead foi movido sem observação. */
  text: string
}

// "Movido de 2. Tentativa de Contato para 3. Conversa Iniciada em 09/12/2026 14:35: cliente pediu retorno à tarde"
// (as mais antigas não têm a hora; movido sem observação termina na hora: "... em 09/12/2026 14:35").
const MOVE_NOTE = /^Movido de (.+?) para (.+?) em (\d{2}\/\d{2}\/\d{4})(?: (\d{2}:\d{2}))?(?:: (.+))?$/

/** Tira o número da etapa ("2. Tentativa de Contato" → "Tentativa de Contato"). */
function stageName(value: string): string {
  return value.replace(/^\d+\.\s*/, '')
}

/** Observações de mudança de etapa do lead, da mais recente para a mais antiga. */
export function parseMoveNotes(notes: string | null | undefined): MoveNote[] {
  if (!notes) return []
  return notes
    .split('\n')
    .map((line) => MOVE_NOTE.exec(line.trim()))
    .filter((match): match is RegExpExecArray => match !== null)
    .map(([, from = '', to = '', date = '', time, text = '']) => ({
      from: stageName(from),
      to: stageName(to),
      date,
      time: time ?? null,
      text,
    }))
    .reverse()
}
