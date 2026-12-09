import { ApiError, apiPost } from './api'
import { saveSession, type SessionAccess, type SessionUser } from './session.service'

interface LoginResponse {
  accessToken: string
  tokenType: string
  expiresAt: string
  user: SessionUser & { phone: string | null; creci: string | null; whatsappConnected: boolean }
  /** Null quando o login não está ligado a uma conta da Equipe. */
  access: SessionAccess | null
}

/** Login válido, mas sem conta da Equipe ligada: sem cargo, nenhuma tela funciona. */
export class NoTeamAccountError extends Error {
  constructor() {
    super('O login não está ligado a uma conta da Equipe')
    this.name = 'NoTeamAccountError'
  }
}

function isLoginResponse(value: unknown): value is LoginResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'accessToken' in value &&
    typeof value.accessToken === 'string' &&
    'expiresAt' in value &&
    typeof value.expiresAt === 'string' &&
    'user' in value &&
    typeof value.user === 'object' &&
    value.user !== null
  )
}

/**
 * Autentica na API (POST /api/auth/login). A API compara o hash da senha e devolve um JWT,
 * que fica na sessão e é enviado como Bearer nas demais chamadas.
 * Retorna null quando e-mail ou senha são inválidos (HTTP 401).
 */
export async function login(email: string, password: string): Promise<SessionUser | null> {
  let body: unknown
  try {
    body = await apiPost<unknown>('/auth/login', { email: email.trim().toLowerCase(), password })
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }

  if (!isLoginResponse(body)) {
    throw new Error('A API devolveu uma resposta de login inválida')
  }

  if (!body.access) throw new NoTeamAccountError()

  const { id, name, email: userEmail, role } = body.user
  const user: SessionUser = { id, name, email: userEmail, role }
  saveSession(user, body.accessToken, body.expiresAt, body.access)
  return user
}
