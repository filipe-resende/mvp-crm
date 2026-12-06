const SESSION_KEY = 'jpaiva-crm:session'

/** Usuário autenticado, como devolvido por POST /api/auth/login. */
export interface SessionUser {
  id: string
  name: string
  email: string
  role: string
}

/** Sessão guardada no navegador: usuário + token JWT (Bearer) e sua expiração. */
export interface Session extends SessionUser {
  accessToken: string
  expiresAt: string
}

function isSession(value: unknown): value is Session {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'name' in value &&
    typeof value.name === 'string' &&
    'email' in value &&
    typeof value.email === 'string' &&
    'role' in value &&
    typeof value.role === 'string' &&
    'accessToken' in value &&
    typeof value.accessToken === 'string' &&
    'expiresAt' in value &&
    typeof value.expiresAt === 'string'
  )
}

function isExpired(session: Session): boolean {
  return Date.parse(session.expiresAt) <= Date.now()
}

export function saveSession(user: SessionUser, accessToken: string, expiresAt: string): void {
  const session: Session = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    accessToken,
    expiresAt,
  }
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

/** Sessão atual; null se não houver login ou se o token já expirou. */
export function getSession(): Session | null {
  const raw = sessionStorage.getItem(SESSION_KEY)

  if (!raw) {
    return null
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isSession(parsed) || isExpired(parsed)) {
      sessionStorage.removeItem(SESSION_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function getAccessToken(): string | null {
  return getSession()?.accessToken ?? null
}

export function updateSession(changes: Partial<Pick<SessionUser, 'name' | 'email'>>): void {
  const current = getSession()
  if (!current) return
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...current, ...changes }))
}

export function clearSession(): void {
  sessionStorage.removeItem(SESSION_KEY)
}
