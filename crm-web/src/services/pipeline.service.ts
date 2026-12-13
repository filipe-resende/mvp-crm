import type { Broker, IncomeRange, Lead, Origin, PipelineData, SourcePage, Stage, Typology } from '@/types/pipeline'
import { apiDelete, apiGet, apiPatch } from './api'

/** Leads por coluna em cada página do quadro (rolagem infinita). */
export const BOARD_PAGE_SIZE = 10

/** Filtros do quadro já no formato da API (`GET /leads/board`). */
export type BoardQuery = Record<string, string | undefined>

/** Uma coluna do quadro: total filtrado da etapa e a página de leads (mais recentes primeiro). */
export interface BoardColumn {
  stageId: string
  total: number
  leads: Lead[]
}

/**
 * Cadastros do pipeline e a primeira página de cada coluna. `stage.total` passa a ser o total da coluna com os filtros
 * e o escopo pedidos (o número no topo da coluna), e `leads` traz só os leads já carregados.
 */
export async function fetchPipelineData(query: BoardQuery = {}): Promise<PipelineData> {
  const [stages, columns, brokers, origins, sourcePages, incomeRanges, typologies] = await Promise.all([
    apiGet<Stage[]>('/stages'),
    apiGet<BoardColumn[]>('/leads/board', { ...query, take: BOARD_PAGE_SIZE }),
    apiGet<Broker[]>('/brokers'),
    apiGet<Origin[]>('/origins'),
    apiGet<SourcePage[]>('/sourcePages'),
    apiGet<IncomeRange[]>('/incomeRanges'),
    apiGet<Typology[]>('/typologies'),
  ])
  const totals = new Map(columns.map((column) => [column.stageId, column.total]))

  return {
    stages: [...stages]
      .sort((a, b) => a.order - b.order)
      .map((stage) => ({ ...stage, total: totals.get(stage.id) ?? 0 })),
    leads: columns.flatMap((column) => column.leads),
    brokers,
    origins,
    sourcePages,
    incomeRanges,
    typologies,
  }
}

/**
 * Cadastros do pipeline com **todos** os leads visíveis (`GET /leads`, sem paginação), para telas que precisam da base
 * inteira (Armazenamento, checagem de telefone duplicado). O quadro pagina 10 por coluna e não serve para isso.
 */
export async function fetchAllLeadsData(): Promise<PipelineData> {
  const [data, leads] = await Promise.all([fetchPipelineData(), apiGet<Lead[]>('/leads')])
  return { ...data, leads }
}

/** Próxima página de uma coluna (`skip` = leads da coluna já carregados). */
/**
 * Quantos leads há no pipeline de quem está logado (menu lateral): a soma das colunas do quadro, no mesmo escopo do
 * Pipeline (corretor: só os leads dele).
 */
export async function fetchPipelineLeadCount(isBroker: boolean): Promise<number> {
  const columns = await apiGet<BoardColumn[]>('/leads/board', isBroker ? { scope: 'mine', take: 1 } : { take: 1 })
  return columns.reduce((sum, column) => sum + column.total, 0)
}

export async function fetchBoardPage(stageId: string, skip: number, query: BoardQuery = {}): Promise<BoardColumn> {
  const [column] = await apiGet<BoardColumn[]>('/leads/board', {
    ...query,
    stageId,
    skip,
    take: BOARD_PAGE_SIZE,
  })
  return column ?? { stageId, total: 0, leads: [] }
}

/** Todos os leads da coluna Encaminhar (a roleta distribui a fila inteira, não só a página carregada). */
export function fetchPoolStageLeads(): Promise<Lead[]> {
  return apiGet<Lead[]>('/leads', { stageId: 'encaminhar' })
}

/** Troca a temperatura ou o nível de consciência do lead. */
export function updateLeadAttribute(lead: Lead, attribute: { kind: 'temperature' | 'awareness'; value: string }) {
  return apiPatch<Lead>(`/leads/${lead.id}`, { [attribute.kind]: attribute.value })
}

/** Move o lead de etapa. Com `notes`, grava também as observações (já com o registro da mudança, ver `appendMoveNote`). */
export async function moveLead(lead: Lead, fromStage: Stage, toStage: Stage, notes?: string | null): Promise<void> {
  // A API atualiza os totais das etapas (o total na tela pode ser o filtrado, não o da etapa).
  void fromStage
  await apiPatch<Lead>(
    `/leads/${lead.id}`,
    notes === undefined ? { stageId: toStage.id } : { stageId: toStage.id, notes },
  )
}

/** Exclui o lead (a API tira o lead do total da etapa; corretor só exclui os leads que estão com ele). */
export async function deleteLead(lead: Lead): Promise<void> {
  await apiDelete<Lead>(`/leads/${lead.id}`)
}

const forwardDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
})

const noteTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * Observações do lead com o registro do encaminhamento no fim (como o `Origem anterior: X` da unificação de
 * origens). Sem observação, as notas ficam como estão.
 */
export function appendForwardNote(notes: string | null | undefined, brokerName: string, note: string): string | null {
  return appendNote(notes, `Encaminhado para ${brokerName}`, note)
}

/** Observações do lead com o registro da mudança de etapa no fim; sem observação, as notas ficam como estão. */
export function appendMoveNote(
  notes: string | null | undefined,
  fromStageName: string,
  toStageName: string,
  note: string,
): string | null {
  // Toda mudança de etapa fica registrada, mesmo sem observação (o cartão mostra "Movido para: etapa data").
  return appendNote(notes, `Movido de ${fromStageName} para ${toStageName}`, note, true)
}

function appendNote(
  notes: string | null | undefined,
  action: string,
  note: string,
  recordWithoutNote = false,
): string | null {
  // Uma linha por registro (o cartão lê as observações linha a linha).
  const trimmedNote = note.trim().replace(/\s*\n\s*/g, ' ')
  if (!trimmedNote && !recordWithoutNote) return notes ?? null
  // "em 09/12/2026 14:35: texto" (o cartão mostra a etapa, a data e a hora da mudança); sem texto, só a data e a hora.
  const now = new Date()
  const stamp = `${action} em ${forwardDateFormatter.format(now)} ${noteTimeFormatter.format(now)}`
  const entry = trimmedNote ? `${stamp}: ${trimmedNote}` : stamp
  return fitNotes(notes?.trim() ? `${notes.trim()}\n${entry}` : entry)
}

/** Limite das observações na API (Lead.MaxNotesLength). */
const MAX_NOTES_LENGTH = 4000
/** Registro de mudança de etapa sem observação ("Movido de X para Y em 09/12/2026 14:35"). */
const BARE_MOVE_LINE = /^Movido de .+ em \d{2}\/\d{2}\/\d{4}(?: \d{2}:\d{2})?$/

/**
 * Mantém as observações no limite da API: descarta primeiro os registros de mudança de etapa sem observação mais
 * antigos e, se ainda passar, as linhas mais antigas.
 */
function fitNotes(notes: string): string {
  const lines = notes.split('\n')
  const length = () => lines.join('\n').length
  for (let index = 0; length() > MAX_NOTES_LENGTH && index < lines.length - 1; ) {
    if (BARE_MOVE_LINE.test(lines[index] ?? '')) lines.splice(index, 1)
    else index++
  }
  while (length() > MAX_NOTES_LENGTH && lines.length > 1) lines.shift()
  return lines.join('\n').slice(-MAX_NOTES_LENGTH)
}

/**
 * Encaminha o lead para outro corretor (PATCH parcial em `brokerId`). Com `notes`, grava também as observações
 * (já com o registro do encaminhamento, ver `appendForwardNote`).
 */
export function forwardLead(lead: Lead, toBrokerId: string, notes?: string | null): Promise<Lead> {
  return apiPatch<Lead>(
    `/leads/${lead.id}`,
    notes === undefined ? { brokerId: toBrokerId } : { brokerId: toBrokerId, notes },
  )
}

/**
 * Manda o lead de Encaminhar para a equipe de um gerente (quem vê todas as equipes): troca a equipe e tira o corretor,
 * para o gerente distribuir. Com `notes`, grava também as observações.
 */
export function forwardLeadToTeam(lead: Lead, managerId: string, notes?: string | null): Promise<Lead> {
  return apiPatch<Lead>(
    `/leads/${lead.id}`,
    notes === undefined ? { managerId, brokerId: null } : { managerId, brokerId: null, notes },
  )
}
