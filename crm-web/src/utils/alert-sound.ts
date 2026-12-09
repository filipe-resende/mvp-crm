/**
 * Aviso sonoro do alerta de lead novo: dois bipes curtos gerados no navegador (Web Audio), sem arquivo de áudio.
 * Os navegadores só liberam o som depois de um clique na página; antes disso a chamada falha em silêncio.
 */
export function playAlertSound(): void {
  const AudioContextClass = window.AudioContext
  if (!AudioContextClass) return
  try {
    const context = new AudioContextClass()
    const beep = (start: number, frequency: number) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, context.currentTime + start)
      gain.gain.exponentialRampToValueAtTime(0.25, context.currentTime + start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + start + 0.28)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(context.currentTime + start)
      oscillator.stop(context.currentTime + start + 0.3)
    }
    beep(0, 880)
    beep(0.35, 1175)
    window.setTimeout(() => void context.close(), 1000)
  } catch {
    // Sem permissão de áudio (nenhum clique ainda): o alerta visual continua aparecendo.
  }
}
