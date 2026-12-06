const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatDateTime(isoDate: string): string {
  return dateTimeFormatter.format(new Date(isoDate)).replace(',', '')
}

const SAO_PAULO_OFFSET_MS = 3 * 60 * 60 * 1000

/** Serializa a data no fuso de Brasília (UTC-03:00, sem horário de verão), no mesmo formato da API. */
export function toSaoPauloIsoString(date: Date): string {
  return `${new Date(date.getTime() - SAO_PAULO_OFFSET_MS).toISOString().slice(0, 19)}-03:00`
}

export function buildWhatsAppUrl(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  const withCountryCode = digits.startsWith('55') ? digits : `55${digits}`
  return `https://wa.me/${withCountryCode}`
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

function splitIsoDate(isoDate: string): [string, string, string] {
  const [year = '', month = '', day = ''] = isoDate.split('-')
  return [year, month, day]
}

export function formatShortDate(isoDate: string): string {
  const [year, month, day] = splitIsoDate(isoDate)
  return `${day}/${month}/${year}`
}

export function formatLongDateRange(from: string, to: string): string {
  const [fromYear, fromMonth, fromDay] = splitIsoDate(from)
  const [toYear, toMonth, toDay] = splitIsoDate(to)
  const fromMonthName = MONTH_NAMES[Number(fromMonth) - 1] ?? fromMonth
  const toMonthName = MONTH_NAMES[Number(toMonth) - 1] ?? toMonth
  const fromLabel =
    fromYear === toYear
      ? `${fromDay} de ${fromMonthName}`
      : `${fromDay} de ${fromMonthName} de ${fromYear}`
  return `${fromLabel} a ${toDay} de ${toMonthName} de ${toYear}`
}

/** Retorna "Dezembro/2026" quando o período cobre um mês inteiro; caso contrário, "dd/mm/aaaa a dd/mm/aaaa". */
export function formatPeriodLabel(from: string, to: string): string {
  const [fromYear, fromMonth, fromDay] = splitIsoDate(from)
  const [toYear, toMonth, toDay] = splitIsoDate(to)
  const lastDay = new Date(Number(toYear), Number(toMonth), 0).getDate()
  const isFullMonth =
    fromYear === toYear &&
    fromMonth === toMonth &&
    Number(fromDay) === 1 &&
    Number(toDay) === lastDay
  if (isFullMonth) {
    const monthName = MONTH_NAMES[Number(fromMonth) - 1] ?? fromMonth
    return `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)}/${fromYear}`
  }
  return `${formatShortDate(from)} a ${formatShortDate(to)}`
}
