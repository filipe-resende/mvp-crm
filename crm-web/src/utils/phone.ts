/** Mantém apenas os dígitos nacionais (DDD + número), descartando o código do país 55. */
export function toPhoneDigits(value: string): string {
  const digits = value.replace(/\D/g, '')
  return digits.length > 11 && digits.startsWith('55') ? digits.slice(2, 13) : digits.slice(0, 11)
}

/**
 * Link de ligação (`tel:+5531999990000`). No computador, abre o programa padrão para ligações do Windows (Vincular ao
 * Celular, que liga pelo chip do celular do corretor); no celular, o discador.
 */
export function toTelHref(value: string): string {
  const digits = toPhoneDigits(value)
  return digits.length >= 10 ? `tel:+55${digits}` : `tel:${digits}`
}

/** Aplica a máscara "(31) 99999-0000" (celular) ou "(31) 3224-0000" (fixo) conforme a digitação. */
export function formatPhoneInput(value: string): string {
  const digits = toPhoneDigits(value)
  if (digits.length === 0) return ''
  if (digits.length <= 2) return `(${digits}`

  const ddd = digits.slice(0, 2)
  const number = digits.slice(2)
  const splitAt = number.length > 8 ? 5 : 4
  if (number.length <= splitAt) return `(${ddd}) ${number}`
  return `(${ddd}) ${number.slice(0, splitAt)}-${number.slice(splitAt)}`
}

export function isValidPhone(value: string): boolean {
  const digits = toPhoneDigits(value)
  return digits.length === 10 || (digits.length === 11 && digits[2] === '9')
}
