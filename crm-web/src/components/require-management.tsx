import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { isBrokerUser } from '@/services/session.service'

/** Telas só da gerência: o corretor que abre o endereço direto volta para o Meu Pipeline (ou `fallback`). */
function RequireManagement({ children, fallback = '/pipeline' }: { children: ReactNode; fallback?: string }) {
  if (isBrokerUser()) return <Navigate to={fallback} replace />
  return children
}

export default RequireManagement
