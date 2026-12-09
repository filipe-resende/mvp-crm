import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { FormField, FormSection } from '@/components/lead/form-field'
import {
  AWARENESS_OPTIONS,
  BUDGET_OPTIONS,
  EMPTY_LEAD_FORM,
  INITIAL_STAGES,
  PAYMENT_OPTIONS,
  PURPOSE_OPTIONS,
  TEMPERATURE_OPTIONS,
  TIMEFRAME_OPTIONS,
  buildNewLead,
  findDuplicate,
  formatCurrencyInput,
  indexLeadsByPhone,
  validateLeadForm,
  type LeadFormValues,
  type SelectOption,
} from '@/components/lead/lead-form'
import { borderClass, inputClass, selectClass } from '@/components/lead/form-styles'
import { BROKER_STAGE_VIEW } from '@/components/pipeline/broker-stages'
import { createLead } from '@/services/lead.service'
import { getSession, isBrokerUser } from '@/services/session.service'
import { fetchPipelineData } from '@/services/pipeline.service'
import type { PipelineData } from '@/types/pipeline'
import { formatPhoneInput } from '@/utils/phone'

type SelectKey = {
  [K in keyof LeadFormValues]: LeadFormValues[K] extends string ? K : never
}[keyof LeadFormValues]

function CreateLeadPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PipelineData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [values, setValues] = useState<LeadFormValues>(EMPTY_LEAD_FORM)
  const [showErrors, setShowErrors] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  // Corretor: cadastro na carteira dele (a API atribui o lead a ele), com os nomes de etapa do Meu Pipeline.
  const isBrokerView = isBrokerUser()

  useEffect(() => {
    let isCancelled = false

    fetchPipelineData()
      .then((pipelineData) => {
        if (!isCancelled) setData(pipelineData)
      })
      .catch(() => {
        if (!isCancelled) {
          setLoadError(
            'Não foi possível carregar os dados do cadastro. Confirme se a API do CRM (crm-app) está em execução.',
          )
        }
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [])

  const phoneIndex = useMemo(() => indexLeadsByPhone(data?.leads ?? []), [data])
  const brokerNames = useMemo(
    () => new Map((data?.brokers ?? []).map((broker) => [broker.id, broker.name])),
    [data],
  )
  const stagesById = useMemo(
    () => new Map((data?.stages ?? []).map((stage) => [stage.id, stage])),
    [data],
  )

  const duplicate = findDuplicate(values.primaryPhone, phoneIndex)
  const errors = validateLeadForm(values)
  const visibleErrors = showErrors ? errors : {}
  const duplicateMessage = duplicate
    ? `Telefone já cadastrado para ${duplicate.name} (${
        duplicate.brokerId ? (brokerNames.get(duplicate.brokerId) ?? 'corretor') : 'sem corretor'
      } · etapa ${stagesById.get(duplicate.stageId)?.name ?? duplicate.stageId}).`
    : undefined
  const isDisabled = isLoading || isSubmitting || !data

  function update<K extends keyof LeadFormValues>(key: K, value: LeadFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    setSubmitError(null)
  }

  function renderSelect<K extends SelectKey>(
    key: K,
    label: string,
    placeholder: string,
    options: SelectOption[],
  ) {
    const id = `lead-${key}`
    return (
      <FormField id={id} label={label} error={visibleErrors[key]}>
        <select
          id={id}
          value={values[key]}
          disabled={isDisabled}
          onChange={(event) => update(key, event.target.value as LeadFormValues[K])}
          className={`${selectClass} ${borderClass(Boolean(visibleErrors[key]))}`}
        >
          <option value="">{placeholder}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </FormField>
    )
  }

  function handleCancel() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/pipeline')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setShowErrors(true)
    if (!data || Object.keys(errors).length > 0 || duplicate) return

    const stage = stagesById.get(values.stageId)
    const origin = data.origins.find((item) => item.id === values.originId)
    if (!stage || !origin) {
      setSubmitError('Etapa ou origem não encontrada. Recarregue a página e tente novamente.')
      return
    }

    setIsSubmitting(true)
    setSubmitError(null)
    try {
      await createLead(buildNewLead(values, new Date()), stage, origin)
      navigate('/pipeline')
    } catch {
      setSubmitError('Não foi possível cadastrar o lead. Tente novamente.')
      setIsSubmitting(false)
    }
  }

  const originOptions = (data?.origins ?? []).map((origin) => ({
    value: origin.id,
    label: origin.name,
  }))
  const incomeOptions = (data?.incomeRanges ?? []).map((range) => ({
    value: range.id,
    label: range.label,
  }))
  const typologyOptions = (data?.typologies ?? []).map((typology) => ({
    value: typology.id,
    label: typology.name,
  }))
  const primaryPhoneError = visibleErrors.primaryPhone ?? duplicateMessage

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary inline-flex items-center justify-center shrink-0 shadow-sm">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                person_add
              </span>
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
              {isBrokerView ? 'Cadastro Completo de Lead — Minha Carteira' : 'Cadastro Completo de Lead — MVP CRM'}
            </h1>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            {isBrokerView
              ? 'Cadastre um novo atendimento diretamente na sua carteira. O sistema valida duplicação de telefone em tempo real.'
              : 'Preencha todos os dados cadastrais obrigatórios. O sistema valida duplicação de telefone em tempo real.'}
          </p>
        </div>
        {isBrokerView && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-variant text-light-primary font-body text-label-md shrink-0 self-start sm:self-auto">
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">person</span>
            <span>Corretor: {getSession()?.name ?? ''}</span>
          </span>
        )}
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-success-container text-on-success-container font-body text-label-md shrink-0 self-start sm:self-auto">
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            verified_user
          </span>
          <span>{isBrokerView ? 'Anti-duplicidade ativo' : 'Anti-duplicidade em tempo real'}</span>
        </span>
      </header>

      {loadError && (
        <p
          role="alert"
          className="px-4 py-3 rounded-md bg-light-error-container text-light-on-error-container font-body text-body-sm"
        >
          {loadError}
        </p>
      )}

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5 w-full">
        <FormSection
          id="sec-identificacao"
          icon="badge"
          title="1. Informações de Identificação e Contato"
          aside={
            <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-body text-label-sm">
              * Campos Obrigatórios
            </span>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              id="lead-name"
              label="Nome Completo *"
              error={visibleErrors.name}
              className="md:col-span-2"
            >
              <input
                id="lead-name"
                type="text"
                required
                autoComplete="off"
                value={values.name}
                disabled={isDisabled}
                onChange={(event) => update('name', event.target.value)}
                placeholder="Ex: Mariana Oliveira Santos"
                aria-invalid={Boolean(visibleErrors.name)}
                className={`${inputClass} ${borderClass(Boolean(visibleErrors.name))}`}
              />
            </FormField>

            <FormField
              id="lead-primaryPhone"
              label={
                <>
                  Telefone principal *{' '}
                  <span className="text-light-primary font-normal">(Anti-duplicidade)</span>
                </>
              }
              error={primaryPhoneError}
            >
              <input
                id="lead-primaryPhone"
                type="tel"
                required
                inputMode="numeric"
                value={values.primaryPhone}
                disabled={isDisabled}
                onChange={(event) => update('primaryPhone', formatPhoneInput(event.target.value))}
                placeholder="(31) 99999-0000"
                aria-invalid={Boolean(primaryPhoneError)}
                className={`${inputClass} font-mono text-mono-sm ${borderClass(Boolean(primaryPhoneError))}`}
              />
            </FormField>

            <FormField
              id="lead-secondaryPhone"
              label={
                <>
                  Telefone 2 <span className="text-light-on-surface-variant font-normal">(Opcional)</span>
                </>
              }
              error={visibleErrors.secondaryPhone}
            >
              <input
                id="lead-secondaryPhone"
                type="tel"
                inputMode="numeric"
                value={values.secondaryPhone}
                disabled={isDisabled}
                onChange={(event) => update('secondaryPhone', formatPhoneInput(event.target.value))}
                placeholder="(31) 3224-0000"
                aria-invalid={Boolean(visibleErrors.secondaryPhone)}
                className={`${inputClass} font-mono text-mono-sm ${borderClass(Boolean(visibleErrors.secondaryPhone))}`}
              />
            </FormField>

            <FormField
              id="lead-email"
              label="E-mail"
              error={visibleErrors.email}
              className="md:col-span-2"
            >
              <input
                id="lead-email"
                type="email"
                value={values.email}
                disabled={isDisabled}
                onChange={(event) => update('email', event.target.value)}
                placeholder="cliente@email.com.br"
                aria-invalid={Boolean(visibleErrors.email)}
                className={`${inputClass} ${borderClass(Boolean(visibleErrors.email))}`}
              />
            </FormField>
          </div>
        </FormSection>

        <FormSection id="sec-perfil" icon="analytics" title="2. Perfil Comercial e Qualificação">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {renderSelect('temperature', 'Temperatura', 'Selecione a temperatura', TEMPERATURE_OPTIONS)}
            {renderSelect(
              'awareness',
              'Nível de Consciência (NC)',
              'Selecione o nível de consciência',
              AWARENESS_OPTIONS,
            )}
            {renderSelect('budgetRange', 'Orçamento Faixa', 'Selecione a faixa de orçamento', BUDGET_OPTIONS)}

            <FormField id="lead-downPayment" label="Valor de Entrada">
              <input
                id="lead-downPayment"
                type="text"
                inputMode="numeric"
                value={values.downPayment}
                disabled={isDisabled}
                onChange={(event) => update('downPayment', formatCurrencyInput(event.target.value))}
                placeholder="Ex: R$ 120.000,00"
                className={`${inputClass} font-mono text-mono-sm ${borderClass(false)}`}
              />
            </FormField>

            {renderSelect('incomeRangeId', 'Renda Mensal', 'Selecione a faixa de renda', incomeOptions)}
            {renderSelect('timeframe', 'Prazo', 'Selecione o prazo', TIMEFRAME_OPTIONS)}
            {renderSelect(
              'paymentMethod',
              'Forma de Pagamento',
              'Selecione a forma de pagamento',
              PAYMENT_OPTIONS,
            )}
            {renderSelect('purpose', 'Finalidade', 'Selecione a finalidade', PURPOSE_OPTIONS)}

            <FormField
              id="lead-originId"
              label="Origem do Lead *"
              error={visibleErrors.originId}
              aside={
                <span className="px-2 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm">
                  {isBrokerView ? 'Carteira do Corretor' : 'Gerente (Livre Escolha)'}
                </span>
              }
            >
              <select
                id="lead-originId"
                required
                value={values.originId}
                disabled={isDisabled}
                onChange={(event) => update('originId', event.target.value)}
                aria-invalid={Boolean(visibleErrors.originId)}
                className={`${selectClass} ${borderClass(Boolean(visibleErrors.originId))}`}
              >
                <option value="">Selecione a Origem (Obrigatório) *</option>
                {originOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
        </FormSection>

        <FormSection id="sec-tipologia" icon="apartment" title="3. Tipologia, Região e Etapa Inicial">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderSelect('typologyId', 'Tipologia', 'Selecione a tipologia', typologyOptions)}

            <FormField id="lead-region" label="Região">
              <input
                id="lead-region"
                type="text"
                value={values.region}
                disabled={isDisabled}
                onChange={(event) => update('region', event.target.value)}
                placeholder="Ex: Savassi, Lourdes, Buritis"
                className={`${inputClass} ${borderClass(false)}`}
              />
            </FormField>

            <div
              role="radiogroup"
              aria-labelledby="lead-stage-label"
              className="flex flex-col gap-2 md:col-span-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  id="lead-stage-label"
                  className="font-body text-label-md font-semibold text-light-on-surface"
                >
                  {isBrokerView ? 'Etapa Inicial no Meu Funil' : 'Etapa Inicial no Funil de Vendas'}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {isBrokerView ? 'Opções: Lead Recebido ou Visita Agendada' : 'Opções: Encaminhar ou Visita Agendada'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {INITIAL_STAGES.map((option) => {
                  const stage = stagesById.get(option.id)
                  const isSelected = values.stageId === option.id
                  return (
                    <label
                      key={option.id}
                      className={`flex items-start gap-3 p-3.5 rounded-md cursor-pointer transition-colors duration-150 ease-out ${
                        isSelected
                          ? 'bg-light-surface-variant/50 border-2 border-light-primary'
                          : 'bg-light-surface-container-low border border-light-outline-variant/60 hover:border-light-primary/60'
                      }`}
                    >
                      <input
                        type="radio"
                        name="etapa-inicial"
                        value={option.id}
                        checked={isSelected}
                        disabled={isDisabled}
                        onChange={() => update('stageId', option.id)}
                        className="mt-0.5 text-light-primary focus:ring-light-primary"
                      />
                      <div className="flex flex-col gap-0.5">
                        <span className="font-body text-title-md text-light-on-surface">
                          {stage
                            ? `${stage.order}. ${isBrokerView ? (BROKER_STAGE_VIEW[stage.id]?.name ?? stage.name) : stage.name}${isBrokerView && stage.id === 'encaminhar' ? ' (Minha Carteira)' : ''}`
                            : option.id}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {isBrokerView && option.id === 'encaminhar' ? 'Atribuído diretamente a você no Pipeline' : option.description}
                        </span>
                      </div>
                    </label>
                  )
                })}
              </div>
            </div>

            <FormField id="lead-notes" label="Observações / Preferências" className="md:col-span-2">
              <textarea
                id="lead-notes"
                rows={3}
                value={values.notes}
                disabled={isDisabled}
                onChange={(event) => update('notes', event.target.value)}
                placeholder="Detalhes adicionais do atendimento, restrições ou preferências de contato..."
                className={`${inputClass} ${borderClass(false)}`}
              />
            </FormField>
          </div>
        </FormSection>

        {submitError && (
          <p
            role="alert"
            className="px-4 py-3 rounded-md bg-light-error-container text-light-on-error-container font-body text-body-sm"
          >
            {submitError}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
          <button
            type="button"
            onClick={handleCancel}
            disabled={isSubmitting}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-light-surface-container-lowest/85 border border-light-outline-variant/60 text-light-on-surface font-body text-label-lg hover:bg-light-surface-container-low transition-colors disabled:opacity-60"
          >
            <span>Cancelar</span>
          </button>
          <button
            type="submit"
            disabled={isDisabled}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg shadow-sm hover:bg-light-primary-container transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              person_add
            </span>
            <span>{isSubmitting ? 'Cadastrando...' : isBrokerView ? 'Cadastrar Lead na Minha Carteira' : 'Cadastrar Lead'}</span>
          </button>
        </div>
      </form>
    </main>
  )
}

export default CreateLeadPage
