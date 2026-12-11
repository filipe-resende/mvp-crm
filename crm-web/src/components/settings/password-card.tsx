import { useState, type FormEvent } from 'react'
import {
  changePassword,
  DEFAULT_MEMBER_PASSWORD,
  InvalidCurrentPasswordError,
} from '@/services/settings.service'
import { cardClass, inputClass, inputErrorClass } from './settings-styles'
import StatusMessage, { type StatusFeedback } from './status-message'

const MIN_PASSWORD_LENGTH = 8

interface PasswordForm {
  current: string
  next: string
  confirmation: string
}

type PasswordErrors = Partial<Record<keyof PasswordForm, string>>

const EMPTY_FORM: PasswordForm = { current: '', next: '', confirmation: '' }

function validatePassword(form: PasswordForm): PasswordErrors {
  const errors: PasswordErrors = {}
  if (!form.current) errors.current = 'Informe a senha atual.'
  if (form.next.length < MIN_PASSWORD_LENGTH) {
    errors.next = `A nova senha deve ter no mínimo ${MIN_PASSWORD_LENGTH} caracteres.`
  } else if (form.next === form.current) {
    errors.next = 'A nova senha deve ser diferente da atual.'
  } else if (form.next === DEFAULT_MEMBER_PASSWORD) {
    errors.next = 'Escolha uma senha diferente da senha padrão de cadastro.'
  }
  if (form.confirmation !== form.next) errors.confirmation = 'As senhas não conferem.'
  return errors
}

interface PasswordCardProps {
  userId: string
  /** Visão do corretor: textos do modelo `corretores/configuracoes`. */
  isBrokerView?: boolean
  /** Troca obrigatória (/trocar-senha): textos próprios e o que fazer depois de trocar. */
  onChanged?: () => void
  className?: string
}

const FIELDS: { key: keyof PasswordForm; label: string; placeholder: string; autoComplete: string }[] = [
  { key: 'current', label: 'Senha Atual', placeholder: '••••••••', autoComplete: 'current-password' },
  { key: 'next', label: 'Nova Senha (mín. 8 caracteres)', placeholder: 'Mínimo de 8 caracteres', autoComplete: 'new-password' },
  { key: 'confirmation', label: 'Confirmar Nova Senha', placeholder: 'Repita a nova senha', autoComplete: 'new-password' },
]

function PasswordCard({ userId, isBrokerView = false, onChanged, className = 'xl:col-span-5' }: PasswordCardProps) {
  const [form, setForm] = useState<PasswordForm>(EMPTY_FORM)
  const [errors, setErrors] = useState<PasswordErrors>({})
  const [isSaving, setIsSaving] = useState(false)
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null)

  function updateField(field: keyof PasswordForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFeedback(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validation = validatePassword(form)
    setErrors(validation)
    if (Object.keys(validation).length > 0) return

    setIsSaving(true)
    try {
      await changePassword(userId, form.current, form.next)
      setForm(EMPTY_FORM)
      setFeedback({ tone: 'success', text: 'Senha alterada com sucesso.' })
      onChanged?.()
    } catch (error) {
      if (error instanceof InvalidCurrentPasswordError) {
        setErrors({ current: error.message })
      } else {
        setFeedback({ tone: 'error', text: 'Não foi possível alterar a senha. Tente novamente.' })
      }
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className={`${className} ${cardClass} flex flex-col justify-between gap-4`}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <h3 className="font-headline text-title-lg text-light-on-surface">Alterar Minha Senha de Acesso</h3>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {onChanged
              ? 'Por segurança, troque a senha que foi definida no seu cadastro (mínimo de 8 caracteres).'
              : isBrokerView
              ? 'Atualize sua senha de acesso à plataforma MVP CRM (mínimo de 8 caracteres). A alteração tem efeito imediato.'
              : 'Atualize sua senha de gerente diretamente no banco de dados. A alteração tem efeito imediato.'}
          </p>
        </div>

        <div className="flex flex-col gap-3.5">
          {FIELDS.map((field) => (
            <label key={field.key} className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">
                {field.label} <span className="text-light-error">*</span>
              </span>
              <input
                type="password"
                value={form[field.key]}
                placeholder={field.placeholder}
                autoComplete={field.autoComplete}
                onChange={(event) => updateField(field.key, event.target.value)}
                aria-invalid={Boolean(errors[field.key])}
                className={errors[field.key] ? inputErrorClass : inputClass}
              />
              {errors[field.key] && (
                <span className="font-body text-body-sm text-light-error">{errors[field.key]}</span>
              )}
            </label>
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-light-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {isBrokerView ? 'Utilize ao menos 8 caracteres com letras e números.' : 'Mantenha sua nova senha em local seguro.'}
          </span>
          <StatusMessage feedback={feedback} />
        </div>
        <button
          type="submit"
          disabled={isSaving}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-accent text-white font-body text-label-md font-semibold shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            {isSaving ? 'progress_activity' : 'key'}
          </span>
          <span>{isSaving ? 'Alterando...' : 'Confirmar Alteração de Senha'}</span>
        </button>
      </div>
    </form>
  )
}

export default PasswordCard
