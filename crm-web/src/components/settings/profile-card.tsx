import { useState, type FormEvent } from 'react'
import { updateManagerProfile } from '@/services/settings.service'
import type { ManagerProfile, ManagerProfileInput } from '@/types/settings'
import { formatPhoneInput, isValidPhone } from '@/utils/phone'
import { cardClass, inputClass, inputErrorClass, primaryButtonClass } from './settings-styles'
import StatusMessage, { type StatusFeedback } from './status-message'

type ProfileErrors = Partial<Record<keyof ManagerProfileInput, string>>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validateProfile(input: ManagerProfileInput): ProfileErrors {
  const errors: ProfileErrors = {}
  if (!input.name.trim()) errors.name = 'Informe o nome completo.'
  if (!EMAIL_PATTERN.test(input.email.trim())) errors.email = 'Informe um e-mail válido.'
  if (input.phone.trim() && !isValidPhone(input.phone)) errors.phone = 'Telefone inválido.'
  return errors
}

interface ProfileCardProps {
  profile: ManagerProfile
  onSaved: (profile: ManagerProfile) => void
  /**
   * Visão do corretor (modelo `corretores/configuracoes`): "Dados Cadastrais do Corretor", e-mail só leitura (quem
   * altera é a gerência) e rodapé com a data de início e a situação da conta.
   */
  broker?: { startDate: string | null; isActive: boolean }
}

const startDateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
})

function ProfileCard({ profile, onSaved, broker }: ProfileCardProps) {
  const isBrokerView = broker !== undefined
  const [form, setForm] = useState<ManagerProfileInput>({
    name: profile.name,
    email: profile.email,
    phone: formatPhoneInput(profile.phone),
    creci: profile.creci,
  })
  const [errors, setErrors] = useState<ProfileErrors>({})
  const [isSaving, setIsSaving] = useState(false)
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null)

  function updateField(field: keyof ManagerProfileInput, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFeedback(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validation = validateProfile(form)
    setErrors(validation)
    if (Object.keys(validation).length > 0) return

    setIsSaving(true)
    try {
      onSaved(await updateManagerProfile(profile.id, form))
      setFeedback({ tone: 'success', text: 'Dados atualizados com sucesso.' })
    } catch {
      setFeedback({ tone: 'error', text: 'Não foi possível salvar os dados. Tente novamente.' })
    } finally {
      setIsSaving(false)
    }
  }

  function handleConnectWhatsApp() {
    setFeedback({
      tone: 'info',
      text: 'A conexão com o WhatsApp Business será habilitada quando a integração do backend estiver disponível.',
    })
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className={`xl:col-span-7 ${cardClass} flex flex-col justify-between gap-4`}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <h3 className="font-headline text-title-lg text-light-on-surface">
              {isBrokerView ? 'Dados Cadastrais do Corretor' : 'Dados do Gerente Geral'}
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm">
              {isBrokerView ? 'Corretor' : 'Gerente Titular'}
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {isBrokerView
              ? 'Edite suas informações de contato e registro profissional na plataforma MVP CRM.'
              : 'Altere suas informações de perfil exibidas na equipe e nas configurações.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="font-body text-label-md text-light-on-surface">
              Nome Completo <span className="text-light-error">*</span>
            </span>
            <input
              type="text"
              value={form.name}
              onChange={(event) => updateField('name', event.target.value)}
              aria-invalid={Boolean(errors.name)}
              className={errors.name ? inputErrorClass : inputClass}
            />
            {errors.name && <span className="font-body text-body-sm text-light-error">{errors.name}</span>}
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-body text-label-md text-light-on-surface">
              {isBrokerView ? 'E-mail de Acesso' : 'E-mail Oficial'}
            </span>
            <input
              type="email"
              readOnly={isBrokerView}
              value={form.email}
              onChange={(event) => updateField('email', event.target.value)}
              aria-invalid={Boolean(errors.email)}
              className={errors.email ? inputErrorClass : inputClass}
            />
            {errors.email && <span className="font-body text-body-sm text-light-error">{errors.email}</span>}
            {isBrokerView && (
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Para alterar o e-mail de acesso, contate o seu gerente.
              </span>
            )}
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-body text-label-md text-light-on-surface">Telefone / WhatsApp</span>
            <input
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(event) => updateField('phone', formatPhoneInput(event.target.value))}
              aria-invalid={Boolean(errors.phone)}
              className={`${errors.phone ? inputErrorClass : inputClass} tabular-nums`}
            />
            {errors.phone && <span className="font-body text-body-sm text-light-error">{errors.phone}</span>}
          </label>

          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="font-body text-label-md text-light-on-surface">{isBrokerView ? 'CRECI' : 'CRECI (Opcional)'}</span>
            <input
              type="text"
              value={form.creci}
              onChange={(event) => updateField('creci', event.target.value)}
              className={inputClass}
            />
          </label>
        </div>

        <div className="p-3.5 rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-body text-title-md text-light-on-surface">Conta WhatsApp do Corretor</span>
              {profile.whatsappConnected ? (
                <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-sm">
                  Conectado
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm">
                  Não Conectado
                </span>
              )}
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              Conecte sua conta do WhatsApp para disparos automáticos e campanhas com seu número Business.
            </p>
          </div>
          <button
            type="button"
            onClick={handleConnectWhatsApp}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-success text-on-success font-body text-label-md shadow-sm hover:opacity-90 transition-opacity"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">chat</span>
            <span>Conectar WhatsApp</span>
          </button>
        </div>
      </div>

      <div className="pt-3 border-t border-light-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          {broker ? (
            <>
              <span className="flex flex-wrap items-center gap-2 font-body text-label-md text-light-on-surface">
                {broker.startDate && (
                  <span>Data de Início: {startDateFormatter.format(new Date(broker.startDate))}</span>
                )}
                <span
                  className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                    broker.isActive
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  {broker.isActive ? 'Conta Ativa' : 'Conta Suspensa'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 font-body text-body-sm text-light-on-surface-variant">
                <span className="material-symbols-outlined text-body-md text-success" aria-hidden="true">verified_user</span>
                Sessão autenticada e protegida na plataforma MVP CRM.
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 font-body text-label-md text-success">
                <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
                <span>Atualizações em tempo real</span>
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Esta conta possui acesso irrestrito a todos os dados da plataforma MVP CRM.
              </span>
            </>
          )}
          <StatusMessage feedback={feedback} />
        </div>
        <button type="submit" disabled={isSaving} className={primaryButtonClass}>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            {isSaving ? 'progress_activity' : 'save'}
          </span>
          <span>{isSaving ? 'Salvando...' : 'Salvar Alterações'}</span>
        </button>
      </div>
    </form>
  )
}

export default ProfileCard
