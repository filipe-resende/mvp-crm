import { describe, expect, it, vi } from 'vitest'
import { ApiError, apiPost } from './api'
import { login, LoginThrottledError, startSession } from './auth.service'
import { getAccessToken, getSession, mustChangePassword } from './session.service'

vi.mock('./api', async (importOriginal) => ({ ...(await importOriginal<typeof import('./api')>()), apiPost: vi.fn() }))
const postMock = vi.mocked(apiPost)

function loginResponse(token: string, changePassword: boolean) {
  return {
    accessToken: token,
    tokenType: 'Bearer',
    expiresAt: '2099-01-01T00:00:00Z',
    user: { id: 'u1', name: 'Ana Souza', email: 'ana@mvpcrm.dev', role: 'Corretor', mustChangePassword: changePassword },
    access: { accountId: 'a1', role: 'corretor', teamId: '9', brokerId: 'ana', seesAllTeams: false },
  }
}

describe('login e sessão', () => {
  it('guarda na sessão que a senha precisa ser trocada', async () => {
    postMock.mockResolvedValue(loginResponse('token-1', true))

    await login('Ana@MvpCrm.dev', 'SenhaInicial@1')

    expect(postMock).toHaveBeenCalledWith('/auth/login', { email: 'ana@mvpcrm.dev', password: 'SenhaInicial@1' })
    expect(mustChangePassword()).toBe(true)
    expect(getAccessToken()).toBe('token-1')
  })

  it('429 vira LoginThrottledError com a mensagem da API', async () => {
    postMock.mockRejectedValue(new ApiError(429, '/auth/login', 'Muitas tentativas de login com senha errada.'))

    await expect(login('ana@mvpcrm.dev', 'x')).rejects.toThrow(LoginThrottledError)
    await expect(login('ana@mvpcrm.dev', 'x')).rejects.toThrow('Muitas tentativas de login com senha errada.')
    expect(getSession()).toBeNull()
  })

  it('401 devolve null (e-mail ou senha inválidos)', async () => {
    postMock.mockRejectedValue(new ApiError(401, '/auth/login'))

    await expect(login('ana@mvpcrm.dev', 'errada')).resolves.toBeNull()
  })

  it('a resposta da troca de senha substitui o token e libera o acesso', () => {
    startSession(loginResponse('token-antigo', true))

    startSession(loginResponse('token-novo', false))

    expect(getAccessToken()).toBe('token-novo')
    expect(mustChangePassword()).toBe(false)
  })
})
