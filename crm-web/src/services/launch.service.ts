import type { Launch, LaunchInput, LaunchUnit, LaunchUnitStatus, NewLaunchUnit } from '@/types/launch'
import { apiDelete, apiGet, apiPatch, apiPost } from './api'

/** Lançamentos (destaques primeiro), cada um com o resumo do espelho de vendas. */
export function fetchLaunches(): Promise<Launch[]> {
  return apiGet<Launch[]>('/launches')
}

export function createLaunch(input: LaunchInput): Promise<Launch> {
  return apiPost<Launch>('/launches', input)
}

export function updateLaunch(id: string, input: LaunchInput): Promise<Launch> {
  return apiPatch<Launch>(`/launches/${id}`, input)
}

/** Exclui o lançamento e todas as suas unidades. */
export function deleteLaunch(id: string): Promise<void> {
  return apiDelete<void>(`/launches/${id}`)
}

export function fetchLaunchUnits(launchId: string): Promise<LaunchUnit[]> {
  return apiGet<LaunchUnit[]>('/launchUnits', { launchId })
}

export function createLaunchUnit(input: NewLaunchUnit): Promise<LaunchUnit> {
  return apiPost<LaunchUnit>('/launchUnits', input)
}

export function updateLaunchUnitStatus(id: string, status: LaunchUnitStatus): Promise<LaunchUnit> {
  return apiPatch<LaunchUnit>(`/launchUnits/${id}`, { status })
}

export function deleteLaunchUnit(id: string): Promise<void> {
  return apiDelete<void>(`/launchUnits/${id}`)
}
