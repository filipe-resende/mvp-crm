import { saveSession, type SessionUser } from './session.service'

interface LoginResponse {
  accessToken: string
  tokenType: string
  expiresAt: string
  user: SessionUser & { phone: string | null; creci: string | null; whatsappConnected: boolean }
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
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  })

  if (response.status === 401) {
    return null
  }

  if (!response.ok) {
    throw new Error(`A requisição de login falhou com status ${response.status}`)
  }

  const body: unknown = await response.json()

  if (!isLoginResponse(body)) {
    throw new Error('A API devolveu uma resposta de login inválida')
  }

  const { id, name, email: userEmail, role } = body.user
  const user: SessionUser = { id, name, email: userEmail, role }
  saveSession(user, body.accessToken, body.expiresAt)
  return user
}
