import axios, { AxiosHeaders, isAxiosError } from 'axios'
import { clearSession, getAccessToken, getAccess, getTeamFocus } from './session.service'

const LOGIN_PATH = '/auth/login'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, path: string) {
    super(`A requisição para ${path} falhou com status ${status}`)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Parâmetros de query string; valores undefined/null são omitidos. */
export type QueryParams = Record<string, string | number | boolean | null | undefined>

/** Cliente HTTP da aplicação: base /api (proxy do Vite para a API .NET), JSON e token Bearer da sessão. */
export const http = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
})

http.interceptors.request.use((config) => {
  const token = getAccessToken()
  if (token) {
    config.headers = AxiosHeaders.from(config.headers)
    config.headers.set('Authorization', `Bearer ${token}`)
  }
  return withTeamFocus(config)
})

/**
 * Rotas que operam numa equipe. Para quem vê todas as equipes, a equipe escolhida no topo vai como `managerId`
 * (query no GET, corpo no POST/PATCH). Gerente e corretor não enviam: a API usa a equipe deles.
 * Só as rotas exatas (ex.: PATCH /leads/{id} nunca recebe managerId, que trocaria a equipe do lead).
 */
const TEAM_SCOPED_PATHS = new Set([
  '/leads',
  '/rouletteDays',
  '/metaAdsSettings',
  '/metaAdsSettings/test',
  '/leadImports',
  '/accounts',
])

function withTeamFocus<T extends { url?: string; method?: string; params?: unknown; data?: unknown }>(config: T): T {
  if (!getAccess()?.seesAllTeams || !config.url || !TEAM_SCOPED_PATHS.has(config.url)) return config
  const managerId = getTeamFocus()
  if (!managerId) return config

  const method = (config.method ?? 'get').toLowerCase()
  const isQuery = method === 'get' || config.url === '/metaAdsSettings/test'
  if (isQuery) {
    const params = typeof config.params === 'object' && config.params !== null ? config.params : {}
    if (!('managerId' in params)) config.params = { ...params, managerId }
  } else if (typeof config.data === 'object' && config.data !== null && !('managerId' in config.data)) {
    config.data = { ...config.data, managerId }
  }
  return config
}

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (!isAxiosError(error) || !error.response) {
      // Falha de rede, timeout ou cancelamento: sem status HTTP.
      return Promise.reject(error instanceof Error ? error : new Error('Falha na requisição'))
    }

    const { status } = error.response
    const path = error.config?.url ?? ''

    if (status === 401 && path !== LOGIN_PATH) {
      // Token ausente, inválido ou expirado: encerra a sessão e volta para o login.
      clearSession()
      if (window.location.pathname !== '/login') {
        window.location.assign('/login')
      }
    }

    return Promise.reject(new ApiError(status, path))
  },
)

// DELETE e PUT de senha respondem 204: o axios entrega data = '' e os helpers devolvem undefined.
function unwrap<T>(data: T | ''): T {
  return (data === '' ? undefined : data) as T
}

export async function apiGet<T>(path: string, params?: QueryParams): Promise<T> {
  const { data } = await http.get<T | ''>(path, { params })
  return unwrap(data)
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const { data } = await http.patch<T | ''>(path, body)
  return unwrap(data)
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const { data } = await http.post<T | ''>(path, body)
  return unwrap(data)
}

export async function apiPut<T>(path: string, body: unknown): Promise<T> {
  const { data } = await http.put<T | ''>(path, body)
  return unwrap(data)
}

export async function apiDelete<T>(path: string): Promise<T> {
  const { data } = await http.delete<T | ''>(path)
  return unwrap(data)
}
