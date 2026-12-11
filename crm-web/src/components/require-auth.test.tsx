import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { saveSession } from '@/services/session.service'
import RequireAuth from './require-auth'

const ACCESS = { accountId: 'a1', role: 'corretor', teamId: '9', brokerId: 'ana', seesAllTeams: false }

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>Tela de login</p>} />
        <Route path="/trocar-senha" element={<RequireAuth><p>Troca de senha</p></RequireAuth>} />
        <Route path="/pipeline" element={<RequireAuth><p>Pipeline</p></RequireAuth>} />
      </Routes>
    </MemoryRouter>,
  )
}

function login(mustChangePassword: boolean) {
  saveSession({ id: 'u1', name: 'Ana', email: 'ana@mvpcrm.dev', role: 'Corretor', mustChangePassword }, 'token',
    '2099-01-01T00:00:00Z', ACCESS)
}

describe('RequireAuth', () => {
  it('sem sessão, vai para o login', () => {
    renderAt('/pipeline')
    expect(screen.getByText('Tela de login')).toBeInTheDocument()
  })

  it('com troca de senha pendente, qualquer tela leva à troca de senha', () => {
    login(true)
    renderAt('/pipeline')
    expect(screen.getByText('Troca de senha')).toBeInTheDocument()
  })

  it('com a senha já trocada, abre a tela pedida', () => {
    login(false)
    renderAt('/pipeline')
    expect(screen.getByText('Pipeline')).toBeInTheDocument()
  })
})
