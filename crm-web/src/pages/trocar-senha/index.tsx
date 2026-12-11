import { useNavigate } from 'react-router'
import MvpLogo from '@/components/brand/mvp-logo'
import PasswordCard from '@/components/settings/password-card'
import { clearSession, getSession } from '@/services/session.service'

/**
 * Troca de senha obrigatória: o login entrou com uma senha definida por outra pessoa (padrão de cadastro, gerência ou
 * login de teste). Até trocar, a API só libera esta tela; depois a sessão segue com o token novo devolvido pela troca.
 */
function ChangePasswordPage() {
  const navigate = useNavigate()
  const session = getSession()

  function handleLogout() {
    clearSession()
    navigate('/login', { replace: true })
  }

  if (!session) return null

  return (
    <main className="min-h-screen bg-light-background flex flex-col">
      <header className="bg-ink text-white px-5 py-4 lg:px-10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <MvpLogo className="w-10 h-10" title="MVP BH" />
          <span aria-hidden="true" className="w-[2px] h-8 bg-accent" />
          <span className="font-headline text-title-lg leading-none">MVP CRM</span>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 font-body text-label-md text-white/80 hover:bg-white/10 hover:text-white transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            logout
          </span>
          Sair
        </button>
      </header>

      <div className="flex-1 flex items-start lg:items-center justify-center px-4 py-8">
        <div className="flex w-full max-w-[480px] flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-headline text-headline-lg text-light-on-surface">Olá, {session.name.split(' ')[0]}</h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Antes de continuar, crie uma senha só sua. A senha atual é a que você recebeu no cadastro.
            </p>
          </div>
          <PasswordCard
            userId={session.id}
            className=""
            onChanged={() => navigate('/pipeline', { replace: true })}
          />
        </div>
      </div>
    </main>
  )
}

export default ChangePasswordPage
