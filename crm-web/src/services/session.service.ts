import type { MockUser } from './auth.service'

const SESSION_KEY = 'jpaiva-crm:session'

export type SessionUser = Omit<MockUser, 'password'>

function isSessionUser(value: unknown): value is SessionUser {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    'name' in value &&
    typeof value.name === 'string' &&
    'email' in value &&
    typeof value.email === 'string' &&
    'role' in value &&
    typeof value.role === 'string'
  )
}

export function saveSession(user: MockUser): void {
  const sessionUser: SessionUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  }
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser))
}

export function getSession(): SessionUser | null {
  const raw = sessionStorage.getItem(SESSION_KEY)

  if (!raw) {
    return null
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    return isSessionUser(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function updateSession(changes: Partial<Pick<SessionUser, 'name' | 'email'>>): void {
  const current = getSession()
  if (!current) return
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...current, ...changes }))
}

export function clearSession(): void {
  sessionStorage.removeItem(SESSION_KEY)
}
