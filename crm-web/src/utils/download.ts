/** Baixa um CSV com BOM UTF-8 para que o Excel reconheça a acentuação. */
export function downloadCsv(fileName: string, content: string) {
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

export function toCsv(lines: (string | number)[][]): string {
  const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`
  return lines.map((line) => line.map(escape).join(';')).join('\r\n')
}
