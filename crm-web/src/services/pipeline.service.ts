import type {
  Broker,
  IncomeRange,
  Lead,
  Origin,
  PipelineData,
  SourcePage,
  Stage,
  Typology,
} from '../types/pipeline'
import { apiDelete, apiGet, apiPatch } from './api'

export async function fetchPipelineData(): Promise<PipelineData> {
  const [stages, leads, brokers, origins, sourcePages, incomeRanges, typologies] =
    await Promise.all([
      apiGet<Stage[]>('/stages'),
      apiGet<Lead[]>('/leads'),
      apiGet<Broker[]>('/brokers'),
      apiGet<Origin[]>('/origins'),
      apiGet<SourcePage[]>('/sourcePages'),
      apiGet<IncomeRange[]>('/incomeRanges'),
      apiGet<Typology[]>('/typologies'),
    ])

  return {
    stages: [...stages].sort((a, b) => a.order - b.order),
    leads,
    brokers,
    origins,
    sourcePages,
    incomeRanges,
    typologies,
  }
}

export async function moveLead(
  lead: Lead,
  fromStage: Stage,
  toStage: Stage,
): Promise<void> {
  await apiPatch<Lead>(`/leads/${lead.id}`, { stageId: toStage.id })
  await Promise.all([
    apiPatch<Stage>(`/stages/${fromStage.id}`, {
      total: Math.max(0, fromStage.total - 1),
    }),
    apiPatch<Stage>(`/stages/${toStage.id}`, { total: toStage.total + 1 }),
  ])
}

export async function deleteLead(lead: Lead, stage: Stage): Promise<void> {
  await apiDelete<Lead>(`/leads/${lead.id}`)
  await apiPatch<Stage>(`/stages/${stage.id}`, {
    total: Math.max(0, stage.total - 1),
  })
}
