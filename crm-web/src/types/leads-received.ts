export interface LeadsReceivedSheet {
  id: string
  title: string | null
  teamName: string | null
  /** false = planilha já desconectada do CRM, com leads que continuam aqui. */
  connected: boolean
}

export interface LeadsReceivedDay {
  date: string
  /** null = lead que não veio de planilha conectada (cadastro manual, importação de arquivo...). */
  sheetId: string | null
  count: number
}

export interface LeadsReceived {
  sheets: LeadsReceivedSheet[]
  days: LeadsReceivedDay[]
}
