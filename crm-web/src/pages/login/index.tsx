import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { login, LoginThrottledError, NoTeamAccountError } from '@/services/auth.service'
import { getSession } from '@/services/session.service'
import MvpLogo from '@/components/brand/mvp-logo'

type AccessMode = 'login' | 'register'
type Feedback = { kind: 'error' | 'info'; message: string }

const DEFAULT_REDIRECT = '/pipeline'

/** Logins do seed de desenvolvimento (senha demo1234). Só aparecem com `pnpm dev`, nunca no build de produção. */
const DEV_LOGINS = [
  {
    email: 'regional@mvpcrm.dev',
    profile: 'Gerente Regional',
    sees: 'Todos os 60 leads e as 23 contas',
  },
  {
    email: 'gerente@mvpcrm.dev',
    profile: 'Gerente (Laura)',
    sees: 'Os 29 leads da equipe dela',
  },
  {
    email: 'gerente2@mvpcrm.dev',
    profile: 'Gerente (Mikaelly)',
    sees: 'Os 31 leads da equipe dela',
  },
  {
    email: 'corretor@mvpcrm.dev',
    profile: 'Corretor (Arthur, equipe da Laura)',
    sees: 'Só os 4 leads dele',
  },
  {
    email: 'corretor2@mvpcrm.dev',
    profile: 'Corretor (Vitor, equipe da Mikaelly)',
    sees: 'Só os leads dele',
  },
]
const DEV_PASSWORD = 'demo1234'

const feedbackClasses: Record<Feedback['kind'], string> = {
  error: 'bg-[#fef2f2] text-[#991b1b]',
  info: 'bg-light-surface-container-low text-light-on-surface-variant',
}

const inputClass =
  'w-full min-h-11 py-2.5 pr-[42px] pl-10 rounded-[10px] border border-light-outline/35 bg-light-surface-container-low/75 text-[13px] text-light-on-surface placeholder:text-[#77817c] outline-none transition-[border-color,box-shadow,background-color] duration-150 ease-out focus:border-light-primary focus:bg-white focus:ring-[3px] focus:ring-light-primary/12 motion-reduce:transition-none'

const inputIconClass = 'material-symbols-outlined pointer-events-none absolute left-3 text-[19px] text-[#565e70]'

const subtleLinkClass =
  'inline-flex items-center gap-1.5 text-xs text-[#565e70] no-underline transition-colors duration-150 ease-out hover:text-light-primary motion-reduce:transition-none'

function getRedirectPath(state: unknown): string {
  if (
    typeof state === 'object' &&
    state !== null &&
    'from' in state &&
    typeof state.from === 'string' &&
    state.from.startsWith('/') &&
    state.from !== '/login'
  ) {
    return state.from
  }

  return DEFAULT_REDIRECT
}

function tabClass(isActive: boolean): string {
  return `inline-flex min-h-10 items-center justify-center gap-1.5 px-2 py-[7px] rounded-[9px] text-[10px] min-[481px]:text-[11px] transition-[background-color,color,box-shadow] duration-150 ease-out motion-reduce:transition-none ${
    isActive
      ? 'bg-white text-light-on-surface font-semibold shadow-[0_1px_4px_rgb(23_27_36/10%)]'
      : 'bg-transparent text-light-on-surface-variant font-medium hover:text-light-on-surface'
  }`
}

function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const redirectPath = getRedirectPath(location.state)
  const [accessMode, setAccessMode] = useState<AccessMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSubmitting(true)
    setFeedback(null)

    try {
      const user = await login(email, password)

      if (!user) {
        setFeedback({ kind: 'error', message: 'E-mail ou senha inválidos.' })
        return
      }

      navigate(redirectPath, { replace: true })
    } catch (error) {
      if (error instanceof LoginThrottledError) {
        setFeedback({ kind: 'error', message: error.message })
        return
      }
      if (error instanceof NoTeamAccountError) {
        setFeedback({
          kind: 'error',
          message: 'Seu login não está ligado a uma conta da Equipe. Peça ao seu gerente para cadastrá-lo.',
        })
        return
      }
      setFeedback({
        kind: 'error',
        message: 'Não foi possível conectar à API. Confirme se a API do CRM (crm-app) está em execução.',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  function selectAccessMode(mode: AccessMode) {
    setAccessMode(mode)
    setFeedback(null)
  }

  if (getSession()) {
    return <Navigate to={redirectPath} replace />
  }

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] bg-light-background">
      {/* Coluna da marca: azul-marinho, com o fio vermelho do logo (MVP|BH) separando marca e mensagem. */}
      <section
        aria-label="MVP BH"
        className="relative bg-ink text-white px-6 py-6 lg:px-14 lg:py-14 flex flex-col justify-between gap-8"
      >
        <div className="flex items-center gap-3">
          <MvpLogo className="w-11 h-11 lg:w-14 lg:h-14" title="MVP BH" />
          <span aria-hidden="true" className="w-[2px] h-9 lg:h-11 bg-accent" />
          <div className="flex flex-col">
            <span className="font-headline text-title-lg lg:text-headline-md leading-none">MVP CRM</span>
            <span className="font-body text-body-sm text-white/60 mt-1">CRM Imobiliário</span>
          </div>
        </div>

        <div className="hidden lg:flex flex-col gap-5 max-w-[30rem]">
          <h1 className="font-display text-[44px] leading-[1.05] font-[750] text-balance">
            Cada lead da MVP BH, do primeiro contato à chave na mão.
          </h1>
          <p className="font-body text-[17px] leading-relaxed text-white/70 text-pretty">
            Pipeline de atendimento, agenda de visitas, propostas e lançamentos da equipe em um só lugar.
          </p>
        </div>

        <p className="hidden lg:block font-body text-body-sm text-white/45">Belo Horizonte · MG</p>
      </section>

      <div className="min-w-0 flex items-start lg:items-center justify-center px-4 py-8 lg:px-12">
        <div className="flex w-full max-w-[440px] flex-col gap-5">
          <header className="flex flex-col gap-1.5">
            <h2 className="font-headline text-headline-lg text-light-on-surface">Acesse sua conta</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Use o e-mail e a senha da sua conta na MVP BH.
            </p>
          </header>

          <section
            aria-label="Acesso ao CRM"
            className="flex w-full flex-col gap-5 p-5 sm:p-6 rounded-lg border border-light-outline-variant/70 bg-light-surface-container-lowest"
          >
            <div
              role="tablist"
              aria-label="Modo de acesso"
              className="grid grid-cols-2 gap-1 p-1 rounded-md border border-light-outline-variant/45 bg-light-surface-container"
            >
              <button
                type="button"
                role="tab"
                aria-selected={accessMode === 'login'}
                onClick={() => selectAccessMode('login')}
                className={tabClass(accessMode === 'login')}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  lock
                </span>
                <span>Entrar no CRM</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={accessMode === 'register'}
                onClick={() => selectAccessMode('register')}
                className={tabClass(accessMode === 'register')}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  person_add
                </span>
                <span>Sou Corretor (Cadastre-se)</span>
              </button>
            </div>

            {accessMode === 'login' ? (
              <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
                <div className="flex flex-col gap-[7px]">
                  <label htmlFor="email" className="text-xs font-semibold text-light-on-surface">
                    E-mail Corporativo
                  </label>
                  <div className="relative flex items-center">
                    <span className={inputIconClass} aria-hidden="true">
                      mail
                    </span>
                    <input
                      autoComplete="email"
                      id="email"
                      name="email"
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="corretor@jpaivaimob.com.br"
                      required
                      type="email"
                      value={email}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-[7px]">
                  <label htmlFor="password" className="text-xs font-semibold text-light-on-surface">
                    Senha
                  </label>
                  <div className="relative flex items-center">
                    <span className={inputIconClass} aria-hidden="true">
                      lock
                    </span>
                    <input
                      autoComplete="current-password"
                      id="password"
                      name="password"
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="••••••••"
                      required
                      type={isPasswordVisible ? 'text' : 'password'}
                      value={password}
                      className={inputClass}
                    />
                    <button
                      aria-label={isPasswordVisible ? 'Ocultar senha' : 'Mostrar senha'}
                      onClick={() => setIsPasswordVisible(!isPasswordVisible)}
                      type="button"
                      className="absolute right-2 grid h-8 w-8 place-items-center rounded-[8px] text-[#565e70] hover:bg-light-surface-container-high hover:text-light-on-surface"
                    >
                      <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                        {isPasswordVisible ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>

                <button
                  disabled={isSubmitting}
                  type="submit"
                  className="mt-0.5 inline-flex min-h-11 items-center justify-center px-4 py-2.5 rounded-md bg-light-primary text-[15px] font-semibold text-white transition-colors duration-150 ease-out enabled:hover:bg-light-primary-container disabled:cursor-wait disabled:opacity-70 motion-reduce:transition-none"
                >
                  {isSubmitting ? 'Entrando...' : 'Entrar'}
                </button>
              </form>
            ) : (
              <div className="flex min-h-[150px] flex-col items-center justify-center gap-3 text-center text-light-on-surface-variant">
                <span className="material-symbols-outlined text-[28px] text-light-primary" aria-hidden="true">
                  person_add
                </span>
                <p className="max-w-[300px] text-[13px] leading-normal">
                  O cadastro de corretores estará disponível em uma próxima etapa.
                </p>
                <button
                  onClick={() => selectAccessMode('login')}
                  type="button"
                  className={`${subtleLinkClass} font-semibold text-light-primary`}
                >
                  Voltar ao login
                </button>
              </div>
            )}

            {feedback && (
              <p
                role="status"
                aria-live="polite"
                className={`-mt-1 px-3 py-2.5 rounded-[9px] text-xs leading-normal ${feedbackClasses[feedback.kind]}`}
              >
                {feedback.message}
              </p>
            )}

            <div className="flex justify-start pt-0.5">
              <button
                type="button"
                className={subtleLinkClass}
                onClick={() =>
                  setFeedback({
                    kind: 'info',
                    message: 'Para redefinir a senha, entre em contato com o administrador.',
                  })
                }
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  help
                </span>
                <span>Esqueci minha senha</span>
              </button>
            </div>

            {import.meta.env.DEV && accessMode === 'login' && (
              <aside
                aria-label="Logins de teste"
                className="flex flex-col gap-2 px-3 py-2.5 rounded-[9px] border border-dashed border-light-outline/40 bg-light-surface-container-low/60"
              >
                <p className="text-[11px] font-semibold text-[#565e70]">
                  Logins de teste (desenvolvimento) · senha {DEV_PASSWORD}
                </p>
                <ul className="flex flex-col gap-1">
                  {DEV_LOGINS.map((item) => (
                    <li key={item.email}>
                      <button
                        type="button"
                        onClick={() => {
                          setEmail(item.email)
                          setPassword(DEV_PASSWORD)
                          setFeedback(null)
                        }}
                        className="w-full text-left px-2 py-1 rounded-md hover:bg-white/70 transition-colors"
                        title="Preencher o formulário com este login"
                      >
                        <span className="block font-mono text-[12px] text-light-on-surface">{item.email}</span>
                        <span className="block text-[11px] text-[#565e70]">
                          {item.profile} · {item.sees}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </aside>
            )}
          </section>

          <a className={subtleLinkClass} href="#portal-publico">
            Ver o portal público da imobiliária
          </a>
        </div>
      </div>
    </main>
  )
}

export default LoginPage
