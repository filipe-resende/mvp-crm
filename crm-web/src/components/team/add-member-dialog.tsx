import { useEffect, useState, type FormEvent } from 'react'
import { getAccess, seesAllTeams } from '@/services/session.service'
import TeamSelect from './team-select'
import { createMember } from '@/services/team.service'
import type { AccountRole, UserAccount } from '@/types/settings'
import type { NewMemberInput } from '@/types/team'
import { formatPhoneInput } from '@/utils/phone'
import {
  DEFAULT_MEMBER_PASSWORD,
  getAssignableRoles,
  MIN_PASSWORD_LENGTH,
  validateNewMember,
  type NewMemberErrors,
} from '@/utils/team'

const ALL_ROLE_OPTIONS: { value: AccountRole; label: string }[] = [
  { value: 'corretor', label: 'Corretor de Imóveis' },
  { value: 'gerente', label: 'Gerente' },
  { value: 'gerente-regional', label: 'Gerente Regional' },
  { value: 'diretor', label: 'Diretor' },
  { value: 'superadmin', label: 'Superadmin' },
]

const EMPTY_INPUT: NewMemberInput = {
  name: '',
  email: '',
  password: DEFAULT_MEMBER_PASSWORD,
  phone: '',
  creci: '',
  role: 'corretor',
}

const labelClass = 'font-body text-label-md font-semibold text-light-on-surface'
const fieldBase =
  'w-full py-2.5 rounded-md bg-light-surface-container-low border text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-1'
const fieldIdle = 'border-light-outline-variant/60 focus:border-light-primary focus:ring-light-primary'
const fieldError = 'border-light-error focus:border-light-error focus:ring-light-error'
const errorTextClass = 'font-body text-body-sm text-light-error'

function fieldClass(hasError: boolean, variant: 'text' | 'mono' = 'text', padding = 'px-3.5'): string {
  const font = variant === 'mono' ? 'font-mono text-mono-sm' : 'font-body text-body-md'
  return `${fieldBase} ${padding} ${font} ${hasError ? fieldError : fieldIdle}`
}

interface AddMemberDialogProps {
  existingEmails: string[]
  onClose: () => void
  onCreated: (account: UserAccount) => void
}

function AddMemberDialog({ existingEmails, onClose, onCreated }: AddMemberDialogProps) {
  // Gerente cadastra corretores; gerente regional, gerentes e corretores; diretor e superadmin, todos os cargos.
  const assignable = getAssignableRoles(getAccess()?.role)
  const ROLE_OPTIONS = ALL_ROLE_OPTIONS.filter((option) => assignable.includes(option.value))
  const canAssignAnyTeam = seesAllTeams()
  const [input, setInput] = useState<NewMemberInput>(EMPTY_INPUT)
  const [errors, setErrors] = useState<NewMemberErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSaving) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isSaving, onClose])

  function update<K extends keyof NewMemberInput>(field: K, value: NewMemberInput[K]) {
    setInput((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validation = validateNewMember(input, existingEmails)
    setErrors(validation)
    if (Object.values(validation).some(Boolean)) return
    // Corretor cadastrado por quem vê todas as equipes entra na equipe escolhida no campo "Equipe".
    if (canAssignAnyTeam && input.role === 'corretor' && !input.managerId) {
      setSubmitError('Escolha a equipe do corretor antes de cadastrá-lo.')
      return
    }

    setIsSaving(true)
    setSubmitError(null)
    try {
      onCreated(await createMember(input))
    } catch {
      setSubmitError('Não foi possível criar o usuário. Tente novamente.')
      setIsSaving(false)
    }
  }

  function handleBackdropClick() {
    if (!isSaving) onClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 bg-light-on-background/35 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleBackdropClick()
      }}
    >
      <div className="w-full max-w-lg max-h-full overflow-y-auto p-6 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/50 shadow-xl flex flex-col gap-5">
        <header className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
                person_add
              </span>
              <h2 id="modal-title" className="font-headline text-headline-md text-light-on-surface">
                Cadastrar Novo Usuário
              </h2>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant text-balance">
              Defina as permissões e dados cadastrais do profissional na plataforma MVP CRM.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar modal"
            disabled={isSaving}
            onClick={onClose}
            className="w-8 h-8 rounded-full text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface inline-flex items-center justify-center transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </button>
        </header>

        <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="novo-nome" className={labelClass}>Nome Completo *</label>
            <input
              id="novo-nome"
              type="text"
              placeholder="Ex: Carlos Santana"
              autoFocus
              value={input.name}
              onChange={(event) => update('name', event.target.value)}
              aria-invalid={Boolean(errors.name)}
              className={fieldClass(Boolean(errors.name))}
            />
            {errors.name && <span className={errorTextClass}>{errors.name}</span>}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="novo-email" className={labelClass}>E-mail de Acesso *</label>
            <input
              id="novo-email"
              type="email"
              placeholder="carlos@forja.com.br"
              value={input.email}
              onChange={(event) => update('email', event.target.value)}
              aria-invalid={Boolean(errors.email)}
              className={fieldClass(Boolean(errors.email))}
            />
            {errors.email && <span className={errorTextClass}>{errors.email}</span>}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="novo-senha" className={labelClass}>Senha Inicial</label>
            <input
              id="novo-senha"
              type="text"
              autoComplete="off"
              value={input.password}
              onChange={(event) => update('password', event.target.value)}
              aria-invalid={Boolean(errors.password)}
              className={fieldClass(Boolean(errors.password), 'mono')}
            />
            {errors.password ? (
              <span className={errorTextClass}>{errors.password}</span>
            ) : (
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Padrão: {DEFAULT_MEMBER_PASSWORD} (mínimo {MIN_PASSWORD_LENGTH} caracteres)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="novo-cargo" className={labelClass}>Nível de Acesso (Cargo) *</label>
              {ROLE_OPTIONS.length === 0 && (
                <span className={errorTextClass}>
                  Seu cargo não pode cadastrar membros. Se você é gerente, saia e entre de novo para atualizar o acesso.
                </span>
              )}
              <select
                id="novo-cargo"
                disabled={ROLE_OPTIONS.length === 0}
                value={input.role}
                onChange={(event) => update('role', event.target.value as AccountRole)}
                className={fieldClass(false, 'text', 'px-3')}
              >
                {ROLE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            {canAssignAnyTeam && input.role === 'corretor' && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="novo-equipe" className={labelClass}>Equipe (Gerente) *</label>
                <TeamSelect
                  id="novo-equipe"
                  value={input.managerId ?? ''}
                  onChange={(value) => update('managerId', value)}
                  className={fieldClass(false, 'text', 'px-3')}
                />
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="novo-creci" className={labelClass}>CRECI</label>
              <input
                id="novo-creci"
                type="text"
                placeholder="Ex: 123456-F"
                value={input.creci}
                onChange={(event) => update('creci', event.target.value)}
                className={fieldClass(false, 'mono')}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="novo-telefone" className={labelClass}>Telefone / WhatsApp</label>
            <input
              id="novo-telefone"
              type="tel"
              inputMode="tel"
              placeholder="(11) 98765-4321"
              value={input.phone}
              onChange={(event) => update('phone', formatPhoneInput(event.target.value))}
              aria-invalid={Boolean(errors.phone)}
              className={fieldClass(Boolean(errors.phone), 'mono')}
            />
            {errors.phone && <span className={errorTextClass}>{errors.phone}</span>}
          </div>

          {submitError && (
            <p role="alert" className={errorTextClass}>
              {submitError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-light-outline-variant/30 mt-1">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-4 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 font-body text-label-md text-light-on-surface hover:bg-light-surface-container-low transition-colors disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSaving ? 'Criando...' : 'Criar Usuário'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default AddMemberDialog
