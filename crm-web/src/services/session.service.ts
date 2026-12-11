const SESSION_KEY = 'jpaiva-crm:session'

/** Usuário autenticado, como devolvido por POST /api/auth/login. */
export interface SessionUser {
  id: string
  name: string
  email: string
  role: string
  /** Senha definida por outra pessoa: a API só libera a troca de senha até o usuário trocá-la. */
  mustChangePassword?: boolean
}

/**
 * O que o usuário enxerga (conta da Equipe ligada ao login). `teamId` = id da conta do gerente da equipe;
 * `seesAllTeams` = gerente regional, diretor ou superadmin.
 */
export interface SessionAccess {
  accountId: string
  role: string
  teamId: string | null
  brokerId: string | null
  seesAllTeams: boolean
}

/** Sessão guardada no navegador: usuário + token JWT (Bearer), expiração e acesso. */
export interface Session extends SessionUser {
  accessToken: string
  expiresAt: string
  access: SessionAccess | null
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
    typeof value.expiresAt === 'string' &&
    // Sem o acesso (sessão de antes do controle por equipe ou salva com access nulo) as telas não sabem o cargo:
    // a sessão é descartada e o usuário faz login de novo.
    'access' in value &&
    typeof value.access === 'object' &&
    value.access !== null &&
    'role' in value.access &&
    typeof value.access.role === 'string'
  )
}

function isExpired(session: Session): boolean {
  return Date.parse(session.expiresAt) <= Date.now()
}

export function saveSession(
  user: SessionUser,
  accessToken: string,
  expiresAt: string,
  access: SessionAccess,
): void {
  const session: Session = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword ?? false,
    accessToken,
    expiresAt,
    access,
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

/** A senha precisa ser trocada antes de usar o sistema (tela /trocar-senha). */
export function mustChangePassword(): boolean {
  return getSession()?.mustChangePassword ?? false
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
  sessionStorage.removeItem(TEAM_FOCUS_KEY)
}

// ---------- Equipe em foco (gerente regional, diretor, superadmin) ----------

/** Chave antiga do seletor "Equipe" do menu (removido): só é limpa ao sair. */
const TEAM_FOCUS_KEY = 'mvp-crm:team-focus'

export function getAccess(): SessionAccess | null {
  return getSession()?.access ?? null
}

/** Gerente regional, diretor e superadmin veem todas as equipes e escolhem uma para operar. */
export function seesAllTeams(): boolean {
  return getAccess()?.seesAllTeams ?? false
}

/** Corretor logado: telas na visão "Meu ..." (só os próprios leads, sem ações da gerência). */
export function isBrokerUser(): boolean {
  return getAccess()?.role === 'corretor'
}
