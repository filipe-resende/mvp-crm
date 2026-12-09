import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { login, NoTeamAccountError } from '@/services/auth.service'
import { getSession } from '@/services/session.service'

type AccessMode = 'login' | 'register'
type Feedback = { kind: 'error' | 'info'; message: string }

const DEFAULT_REDIRECT = '/pipeline'

/** Logins do seed de desenvolvimento (senha demo1234). Só aparecem com `pnpm dev`, nunca no build de produção. */
const DEV_LOGINS = [
  { email: 'regional@mvpcrm.dev', profile: 'Gerente Regional', sees: 'Todos os 60 leads e as 23 contas' },
  { email: 'gerente@mvpcrm.dev', profile: 'Gerente (Laura)', sees: 'Os 29 leads da equipe dela' },
  { email: 'gerente2@mvpcrm.dev', profile: 'Gerente (Mikaelly)', sees: 'Os 31 leads da equipe dela' },
  { email: 'corretor@mvpcrm.dev', profile: 'Corretor (Arthur, equipe da Laura)', sees: 'Só os 4 leads dele' },
]
const DEV_PASSWORD = 'demo1234'

const feedbackClasses: Record<Feedback['kind'], string> = {
  error: 'bg-[#fef2f2] text-[#991b1b]',
  info: 'bg-light-surface-container-low text-light-on-surface-variant',
}

const inputClass =
  'w-full min-h-11 py-2.5 pr-[42px] pl-10 rounded-[10px] border border-light-outline/35 bg-light-surface-container-low/75 text-[13px] text-light-on-surface placeholder:text-[#77817c] outline-none transition-[border-color,box-shadow,background-color] duration-150 ease-out focus:border-light-primary focus:bg-white focus:ring-[3px] focus:ring-light-primary/12 motion-reduce:transition-none'

const inputIconClass =
  'material-symbols-outlined pointer-events-none absolute left-3 text-[19px] text-[#59645f]'

const subtleLinkClass =
  'inline-flex items-center gap-1.5 text-xs text-[#59645f] no-underline transition-colors duration-150 ease-out hover:text-light-primary motion-reduce:transition-none'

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
      ? 'bg-white text-light-on-surface font-semibold shadow-[0_1px_4px_rgb(24_28_28/10%)]'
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
      if (error instanceof NoTeamAccountError) {
        setFeedback({
          kind: 'error',
          message: 'Seu login não está ligado a uma conta da Equipe. Peça ao seu gerente para cadastrá-lo.',
        })
        return
      }
      setFeedback({
        kind: 'error',
        message:
          'Não foi possível conectar à API. Confirme se a API do CRM (crm-app) está em execução.',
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
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-light-background px-4 py-7 min-[481px]:py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(circle_at_10%_12%,rgb(13_92_75/10%),transparent_30rem),radial-gradient(circle_at_96%_35%,rgb(217_119_6/9%),transparent_28rem),radial-gradient(circle_at_20%_100%,rgb(219_229_223/70%),transparent_32rem)]"
      />

      <div className="relative z-[1] flex w-full max-w-[500px] flex-col items-center gap-[18px] min-[481px]:gap-5">
        <div className="flex items-center gap-3 px-[18px] py-3 min-[481px]:px-6 min-[481px]:py-3.5 rounded-lg border border-white/90 bg-white/82 shadow-[0_2px_8px_rgb(24_28_28/5%)] backdrop-blur-[16px]">
          <div
            aria-hidden="true"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-light-primary text-white shadow-[0_2px_5px_rgb(0_67_53/18%)]"
          >
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 19 10.5 5 14 12.5 16.5 8 20 19H4Z"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
              <path
                d="M10.5 19v-6"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="2"
              />
            </svg>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-headline text-xl font-bold leading-none tracking-[0.08em] text-light-primary">
              MVP CRM
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.11em] text-light-on-surface-variant">
              Inteligência Comercial Imobiliária
            </span>
          </div>
        </div>

        <header className="flex flex-col items-center gap-2.5 text-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-[5px] rounded-full border border-light-outline-variant/60 bg-light-surface-variant/75 text-[11px] font-semibold text-light-primary">
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              auto_awesome
            </span>
            <span>Powered by AI</span>
          </span>
          <h1 className="max-w-[440px] font-headline text-[19px] min-[481px]:text-[21px] font-semibold leading-[1.3] text-balance text-light-on-surface">
            A Plataforma de Inteligência Comercial para Imobiliárias
          </h1>
          <p className="max-w-[370px] text-sm leading-[1.55] text-pretty text-light-on-surface-variant">
            Acesse seu pipeline de atendimento, carteira de clientes e espelho
            de lançamentos.
          </p>
        </header>

        <section
          aria-label="Acesso ao CRM"
          className="flex w-full flex-col gap-[18px] p-[18px] min-[481px]:gap-5 min-[481px]:p-6 rounded-xl border border-white/90 bg-white/86 shadow-[0_12px_30px_rgb(24_28_28/7%),0_1px_3px_rgb(24_28_28/4%)] backdrop-blur-[18px]"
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
                    className="absolute right-2 grid h-8 w-8 place-items-center rounded-[8px] text-[#59645f] hover:bg-light-surface-container-high hover:text-light-on-surface"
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
                className="mt-0.5 inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-light-primary text-sm font-semibold text-white shadow-[0_2px_5px_rgb(0_67_53/15%)] transition-[background-color,transform] duration-150 ease-out enabled:hover:-translate-y-px enabled:hover:bg-light-primary-container disabled:cursor-wait disabled:opacity-70 motion-reduce:transition-none"
              >
                <span>{isSubmitting ? 'Verificando...' : 'Entrar no Painel'}</span>
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  arrow_forward
                </span>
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
                  message:
                    'Para redefinir a senha, entre em contato com o administrador.',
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
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#59645f]">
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
                      <span className="block text-[11px] text-[#59645f]">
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
          <span>Ver o portal público da imobiliária</span>
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            arrow_forward
          </span>
        </a>
      </div>
    </main>
  )
}

export default LoginPage
