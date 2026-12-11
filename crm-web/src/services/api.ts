import axios, { AxiosHeaders, isAxiosError } from 'axios'
import { clearSession, getAccessToken } from './session.service'

const LOGIN_PATH = '/auth/login'
/** Tela da troca de senha obrigatória (senha definida por outra pessoa). */
export const CHANGE_PASSWORD_ROUTE = '/trocar-senha'

export class ApiError extends Error {
  readonly status: number
  /** Mensagem da API para o usuário (campo `detail` do ProblemDetails), quando houver. */
  readonly detail: string | null

  constructor(status: number, path: string, detail: string | null = null) {
    super(`A requisição para ${path} falhou com status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

function problemDetail(data: unknown): string | null {
  if (typeof data !== 'object' || data === null || !('detail' in data)) return null
  return typeof data.detail === 'string' ? data.detail : null
}

/** Código do ProblemDetails (extensão `code`), ex.: `password-change-required`. */
function problemCode(data: unknown): string | null {
  if (typeof data !== 'object' || data === null || !('code' in data)) return null
  return typeof data.code === 'string' ? data.code : null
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
  return config
})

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

    if (status === 403 && problemCode(error.response.data) === 'password-change-required') {
      // A senha ainda não foi trocada (a sessão no navegador pode estar desatualizada): vai para a troca obrigatória.
      if (window.location.pathname !== CHANGE_PASSWORD_ROUTE) {
        window.location.assign(CHANGE_PASSWORD_ROUTE)
      }
    }

    return Promise.reject(new ApiError(status, path, problemDetail(error.response.data)))
  },
)

// DELETE responde 204: o axios entrega data = '' e os helpers devolvem undefined.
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
