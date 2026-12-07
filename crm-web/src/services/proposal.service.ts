import type { Launch } from '@/types/launch'
import type { Broker, Lead, Stage } from '@/types/pipeline'
import type { Proposal, ProposalInput, ProposalStatus } from '@/types/proposal'
import { apiDelete, apiGet, apiPatch, apiPost } from './api'

function byName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export interface ProposalLookups {
  brokers: Broker[]
  stages: Stage[]
}

export async function fetchProposalLookups(): Promise<ProposalLookups> {
  const [brokers, stages] = await Promise.all([apiGet<Broker[]>('/brokers'), apiGet<Stage[]>('/stages')])
  return { brokers: byName(brokers), stages }
}

/** Cadastros usados pelo montador: corretores, leads (para vincular o cliente) e lançamentos (sugestões). */
export interface MontadorLookups {
  brokers: Broker[]
  leads: Lead[]
  launches: Launch[]
}

export async function fetchMontadorLookups(): Promise<MontadorLookups> {
  const [brokers, leads, launches] = await Promise.all([
    apiGet<Broker[]>('/brokers'),
    apiGet<Lead[]>('/leads'),
    apiGet<Launch[]>('/launches'),
  ])
  return { brokers: byName(brokers), leads: byName(leads), launches: byName(launches) }
}

/** Propostas da mais recente para a mais antiga. */
export function fetchProposals(): Promise<Proposal[]> {
  return apiGet<Proposal[]>('/proposals')
}

export function fetchProposal(id: string): Promise<Proposal> {
  return apiGet<Proposal>(`/proposals/${id}`)
}

export function createProposal(input: ProposalInput): Promise<Proposal> {
  return apiPost<Proposal>('/proposals', input)
}

export function updateProposal(id: string, input: ProposalInput): Promise<Proposal> {
  return apiPatch<Proposal>(`/proposals/${id}`, input)
}

export function updateProposalStatus(id: string, status: ProposalStatus): Promise<Proposal> {
  return apiPatch<Proposal>(`/proposals/${id}`, { status })
}

export function deleteProposal(id: string): Promise<void> {
  return apiDelete<void>(`/proposals/${id}`)
}

/** Ficha do lead vinculado à proposta. */
export function fetchLead(id: string): Promise<Lead> {
  return apiGet<Lead>(`/leads/${id}`)
}
