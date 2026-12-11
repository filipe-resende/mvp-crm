import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { CHANGE_PASSWORD_ROUTE } from '@/services/api'
import { getSession } from '@/services/session.service'

function RequireAuth({ children }: { children: ReactNode }) {
  const location = useLocation()
  const session = getSession()

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  // Senha definida por outra pessoa: nada além da troca de senha até ela ser feita (a API também bloqueia).
  if (session.mustChangePassword && location.pathname !== CHANGE_PASSWORD_ROUTE) {
    return <Navigate to={CHANGE_PASSWORD_ROUTE} replace />
  }

  return children
}

export default RequireAuth
