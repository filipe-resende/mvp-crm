import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { MontadorSection, RequiredMark, TableSelector } from '@/components/proposal/montador-parts'
import ImagesSection from '@/components/proposal/montador/images-section'
import PaymentSection from '@/components/proposal/montador/payment-section'
import PrintPreview from '@/components/proposal/montador/print-preview'
import ScenariosSection from '@/components/proposal/montador/scenarios-section'
import {
  glassPanelClass,
  montadorErrorClass,
  montadorFieldClass,
  montadorLabelClass,
  outlineButtonClass,
  solidButtonClass,
} from '@/components/proposal/proposal-styles'
import { LoadErrorBanner, LoadingState } from '@/components/settings/load-state'
import { ApiError } from '@/services/api'
import { getAccess, isBrokerUser } from '@/services/session.service'
import {
  createProposal,
  fetchMontadorLookups,
  fetchProposal,
  updateProposal,
  type MontadorLookups,
} from '@/services/proposal.service'
import type { Proposal, ProposalStatus, ProposalTable } from '@/types/proposal'
import {
  brokerDisplayName,
  buildProposalInput,
  emptyMontadorForm,
  finalPrice,
  formatMoney,
  maskMoney,
  moneyInputValue,
  nextKey,
  parseInteger,
  parseMoney,
  parsePercent,
  proposalToForm,
  validateMontadorForm,
  type MontadorFormErrors,
  type MontadorFormValues,
  type ScenarioForm,
  type SignalForm,
} from '@/utils/proposal'
import {
  currentMonth,
  downPaymentDetail,
  parseDeliveryForecast,
  scenarioTitle,
  simulate,
  type SimulationResult,
} from '@/utils/proposal-simulation'

const LIST_PATH = '/propostas-comerciais'

/** Ação escolhida no envio: o botão do topo salva; o do rodapé salva e gera (status "enviada"). */
type SubmitMode = 'save' | 'generate'

function submitErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 400) {
    return 'A API recusou os dados da proposta. Confira os campos obrigatórios, os valores e o bônus de ITBI (só na tabela Caixa).'
  }
  if (error instanceof ApiError && error.status === 404) {
    return 'A proposta não existe mais. Volte à lista de propostas.'
  }
  return 'Não foi possível salvar a proposta. Tente novamente.'
}

function MontadorPropostaPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEditing = Boolean(id)

  const [lookups, setLookups] = useState<MontadorLookups | null>(null)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [values, setValues] = useState<MontadorFormValues>(() => emptyMontadorForm())
  // Corretor: a proposta é sempre dele (sem "Corretor Responsável") e só vincula leads dele.
  const isBrokerView = isBrokerUser()
  const myBrokerId = getAccess()?.brokerId ?? ''
  const [errors, setErrors] = useState<MontadorFormErrors>({})
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [saving, setSaving] = useState<SubmitMode | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)

  useEffect(() => {
    let isCancelled = false
    Promise.all([fetchMontadorLookups(), id ? fetchProposal(id) : Promise.resolve(null)])
      .then(([loadedLookups, loadedProposal]) => {
        if (isCancelled) return
        setLookups(loadedLookups)
        setProposal(loadedProposal)
        const financedPercent = loadedLookups.caixaSettings.defaultFinancedPercent
        setValues(
          loadedProposal
            ? proposalToForm(loadedProposal, financedPercent)
            : { ...emptyMontadorForm(financedPercent), brokerId: isBrokerUser() ? (getAccess()?.brokerId ?? '') : '' },
        )
        setLoadError(false)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [id, reloadKey])

  const linkedLead = useMemo(
    () => lookups?.leads.find((lead) => lead.id === values.leadId) ?? null,
    [lookups, values.leadId],
  )

  const listPrice = parseMoney(values.listPrice)
  const discount = parseMoney(values.discount)
  const salePrice = finalPrice(values)

  // Simulação recalculada a cada alteração, com os Parâmetros Caixa vigentes.
  const contractMonth = proposal ? proposal.createdAt.slice(0, 7) : currentMonth()
  const sim: SimulationResult | null = useMemo(() => {
    if (!lookups) return null
    return simulate(
      {
        table: values.table,
        salePrice,
        program: values.program,
        amortization: values.amortization,
        clientIncome: parseMoney(values.clientIncome),
        appraisalValue: parseMoney(values.appraisalValue),
        financedPercent: parsePercent(values.financedPercent),
        actValue: parseMoney(values.actValue),
        signals: values.signals.map((signal) => ({ value: parseMoney(signal.value), month: signal.month })),
        installmentCount: parseInteger(values.installmentCount),
        constructionMonths: parseInteger(values.constructionMonths),
        installmentStart: values.installmentStart,
        installmentStartMonth: values.installmentStartMonth,
        deliveryForecast: values.deliveryForecast,
        contractMonth,
      },
      lookups.caixaSettings,
    )
  }, [lookups, values, salePrice, contractMonth])

  function setField<K extends keyof MontadorFormValues>(field: K, value: MontadorFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function setSignal(index: number, patch: Partial<SignalForm>) {
    setValues((current) => ({
      ...current,
      signals: current.signals.map((signal, position) => (position === index ? { ...signal, ...patch } : signal)),
    }))
    setErrors((current) => ({ ...current, signals: undefined, actValue: undefined }))
  }

  /** Empreendimento igual a um lançamento: sugere a previsão de entrega cadastrada (se ainda vazia). */
  function handleDevelopmentChange(name: string) {
    const launch = lookups?.launches.find((item) => item.name.toLowerCase() === name.trim().toLowerCase())
    const forecast = launch ? parseDeliveryForecast(launch.deliveryForecast) : null
    setValues((current) => ({
      ...current,
      developmentName: name,
      deliveryForecast: current.deliveryForecast || forecast || '',
    }))
    setErrors((current) => ({ ...current, developmentName: undefined }))
  }

  /** Novo cenário (ou atualização) com os valores da simulação atual. */
  const scenarioFromSimulation = useCallback((): ScenarioForm => {
    const count = parseInteger(values.installmentCount)
    const isCaixa = values.table === 'caixa'
    return {
      key: nextKey('cenario'),
      title: sim ? scenarioTitle(values.table, values.amortization, sim.financingPercent, count) : '',
      highlight: isCaixa && values.itbiBonus ? 'Bônus ITBI' : '',
      downPayment: sim ? moneyInputValue(sim.downPayment) : '',
      financing: sim ? moneyInputValue(sim.financing) : '',
      downPaymentDetail: sim
        ? downPaymentDetail(parseMoney(values.actValue), values.signals.map((signal) => parseMoney(signal.value)), count,
          sim.installment, sim.hasCorrection)
        : '',
      postKeyInstallment: sim && isCaixa ? moneyInputValue(sim.postKeyInstallment) : '',
      system: values.amortization,
      note: '',
    }
  }, [sim, values])

  /** Vincular um lead preenche nome/telefone (somente leitura) e sugere o corretor do lead. */
  function handleLeadChange(leadId: string) {
    const lead = lookups?.leads.find((item) => item.id === leadId)
    setValues((current) => ({
      ...current,
      leadId,
      clientName: lead ? lead.name : '',
      clientPhone: lead ? lead.primaryPhone : '',
      brokerId: isBrokerView ? myBrokerId : (lead?.brokerId ?? current.brokerId),
    }))
    setErrors((current) => ({ ...current, clientName: undefined, brokerId: undefined }))
  }

  /** O bônus de ITBI só existe na tabela Caixa: ao trocar de tabela ele é desligado. */
  function handleTableChange(table: ProposalTable) {
    setValues((current) => ({ ...current, table, itbiBonus: table === 'caixa' ? current.itbiBonus : false }))
  }

  async function submit(mode: SubmitMode) {
    if (!lookups) return
    const validation = validateMontadorForm(values, sim?.errors ?? [])
    setErrors(validation)
    if (Object.keys(validation).length > 0) {
      setSubmitError('Corrija os campos destacados antes de salvar.')
      return
    }

    // "Salvar Proposta" guarda como rascunho (ou mantém o status, ao editar); "Salvar e Gerar" marca como enviada.
    const status: ProposalStatus = mode === 'generate' ? 'enviada' : (proposal?.status ?? 'rascunho')
    const input = buildProposalInput(values, status, lookups.launches)

    setSaving(mode)
    setSubmitError(null)
    try {
      const saved = id ? await updateProposal(id, input) : await createProposal(input)
      const action = mode === 'generate' ? 'gerada' : isEditing ? 'atualizada' : 'salva como rascunho'
      navigate(LIST_PATH, {
        state: { feedback: { tone: 'success', text: `Proposta de ${saved.clientName} ${action}.` } },
      })
    } catch (error) {
      setSubmitError(submitErrorMessage(error))
      setSaving(null)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submit('generate')
  }

  const isBusy = saving !== null

  if (loadError) {
    return (
      <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
        <LoadErrorBanner
          message={isEditing ? 'Não foi possível carregar a proposta.' : 'Não foi possível carregar os cadastros do montador.'}
          onRetry={() => setReloadKey((key) => key + 1)}
        />
        <Link to={LIST_PATH} className={`${outlineButtonClass} w-fit`}>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">arrow_back</span>
          <span>Voltar às Propostas</span>
        </Link>
      </main>
    )
  }

  if (!lookups || !sim || (isEditing && !proposal)) {
    return (
      <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
        <LoadingState label="Carregando montador de propostas..." />
      </main>
    )
  }

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6">
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
        <header className={`p-5 ${glassPanelClass} flex flex-col gap-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to={LIST_PATH}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-surface-container-low border border-light-outline-variant/60 text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-variant/60 font-body text-label-md transition-colors"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">arrow_back</span>
              <span>Voltar às Propostas</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              <button type="button" onClick={() => setIsPreviewOpen(true)} className={outlineButtonClass}>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">picture_as_pdf</span>
                <span>Prévia de Impressão (PDF)</span>
              </button>
              <button type="button" disabled={isBusy} onClick={() => void submit('save')} className={solidButtonClass}>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">save</span>
                <span>{saving === 'save' ? 'Salvando...' : 'Salvar Proposta'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              {isEditing ? 'Editar Proposta Comercial' : 'Montador de Propostas Comerciais'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Configure os dados do imóvel, selecione uma das 3 tabelas de pagamento e simule até 3 cenários comparativos.
            </p>
          </div>
        </header>

        <MontadorSection number={1} titleId="sec1-title" title="Empreendimento, Unidade & Cliente">
          {/* Extra da gerência (não está no modelo do corretor): vínculo com lead e corretor responsável. */}
          <div className={`grid grid-cols-1 ${isBrokerView ? '' : 'md:grid-cols-2'} gap-4 p-3 rounded-lg bg-light-surface-variant/40 border border-light-outline-variant/40`}>
            <label className="flex flex-col gap-1.5">
              <span className={montadorLabelClass}>Lead Vinculado (opcional)</span>
              <select
                value={values.leadId}
                onChange={(event) => handleLeadChange(event.target.value)}
                className={montadorFieldClass(false)}
              >
                <option value="">Sem lead — digitar o cliente</option>
                {lookups.leads.filter((lead) => !isBrokerView || lead.brokerId === myBrokerId).map((lead) => (
                  <option key={lead.id} value={lead.id}>{lead.name} · {lead.primaryPhone}</option>
                ))}
              </select>
            </label>
            {!isBrokerView && (
              <label className="flex flex-col gap-1.5">
                <span className={montadorLabelClass}>Corretor Responsável <RequiredMark /></span>
                <select
                  value={values.brokerId}
                  aria-invalid={Boolean(errors.brokerId)}
                  onChange={(event) => setField('brokerId', event.target.value)}
                  className={montadorFieldClass(Boolean(errors.brokerId))}
                >
                  <option value="">Selecione o corretor</option>
                  {lookups.brokers.map((broker) => (
                    <option key={broker.id} value={broker.id}>{brokerDisplayName(broker.name)}</option>
                  ))}
                </select>
                {errors.brokerId && <span className={montadorErrorClass}>{errors.brokerId}</span>}
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className={montadorLabelClass}>Nome do Cliente <RequiredMark /></span>
              <input
                type="text"
                placeholder="Ex: João da Silva"
                maxLength={200}
                value={values.clientName}
                disabled={Boolean(linkedLead)}
                aria-invalid={Boolean(errors.clientName)}
                onChange={(event) => setField('clientName', event.target.value)}
                className={montadorFieldClass(Boolean(errors.clientName))}
              />
              {errors.clientName && <span className={montadorErrorClass}>{errors.clientName}</span>}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className={montadorLabelClass}>Telefone do Cliente</span>
              <input
                type="tel"
                placeholder="(31) 99999-9999"
                maxLength={30}
                value={values.clientPhone}
                disabled={Boolean(linkedLead)}
                onChange={(event) => setField('clientPhone', event.target.value)}
                className={montadorFieldClass(false)}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className={montadorLabelClass}>Nome do Empreendimento <RequiredMark /></span>
              <input
                type="text"
                list="montador-lancamentos"
                placeholder="Ex: Residencial Horizonte"
                maxLength={200}
                value={values.developmentName}
                aria-invalid={Boolean(errors.developmentName)}
                onChange={(event) => handleDevelopmentChange(event.target.value)}
                className={montadorFieldClass(Boolean(errors.developmentName))}
              />
              <datalist id="montador-lancamentos">
                {lookups.launches.map((launch) => (
                  <option key={launch.id} value={launch.name} />
                ))}
              </datalist>
              {errors.developmentName && <span className={montadorErrorClass}>{errors.developmentName}</span>}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className={montadorLabelClass}>Unidade <RequiredMark /></span>
              <input
                type="text"
                placeholder="Ex: Apto 502"
                maxLength={100}
                value={values.unit}
                aria-invalid={Boolean(errors.unit)}
                onChange={(event) => setField('unit', event.target.value)}
                className={montadorFieldClass(Boolean(errors.unit))}
              />
              {errors.unit && <span className={montadorErrorClass}>{errors.unit}</span>}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className={montadorLabelClass}>Tipologia / Descrição da Unidade</span>
              <input
                type="text"
                placeholder="Ex: 2 Quartos • 58 m²"
                maxLength={200}
                value={values.typology}
                onChange={(event) => setField('typology', event.target.value)}
                className={montadorFieldClass(false)}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className={montadorLabelClass}>Vagas de Garagem</span>
              <input
                type="text"
                placeholder="Ex: 1 Vaga Livre"
                maxLength={100}
                value={values.parkingSpaces}
                onChange={(event) => setField('parkingSpaces', event.target.value)}
                className={montadorFieldClass(false)}
              />
            </label>
          </div>

          <div className="p-4 rounded-lg bg-light-surface-container-low/80 border border-light-outline-variant/50 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">sell</span>
              <h3 className="font-headline text-title-md text-light-on-surface">Valores &amp; Bonificações</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
              <label className="flex flex-col gap-1.5">
                <span className={montadorLabelClass}>Valor de Tabela (R$) <RequiredMark /></span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0,00"
                  value={values.listPrice}
                  aria-invalid={Boolean(errors.listPrice)}
                  onChange={(event) => setField('listPrice', maskMoney(event.target.value))}
                  className={montadorFieldClass(Boolean(errors.listPrice), 'bg-light-surface-container-lowest font-mono tabular-nums')}
                />
                {errors.listPrice && <span className={montadorErrorClass}>{errors.listPrice}</span>}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className={montadorLabelClass}>Desconto Concedido (R$)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0,00"
                  value={values.discount}
                  aria-invalid={Boolean(errors.discount)}
                  onChange={(event) => setField('discount', maskMoney(event.target.value))}
                  className={montadorFieldClass(Boolean(errors.discount), 'bg-light-surface-container-lowest font-mono tabular-nums')}
                />
                {errors.discount && <span className={montadorErrorClass}>{errors.discount}</span>}
              </label>

              <div className="p-3 rounded-md bg-success-container/55 border border-success/35 flex flex-col justify-center gap-0.5">
                <span className="font-body text-label-sm uppercase tracking-wide text-on-success-container">Valor Final de Venda</span>
                <span className="font-headline text-headline-md text-on-success-container tabular-nums" aria-live="polite">
                  {formatMoney(Math.max(salePrice, 0))}
                </span>
                {discount > 0 && discount < listPrice && (
                  <span className="font-body text-body-sm text-on-success-container">
                    ✓ Desconto de {formatMoney(discount)} aplicado
                  </span>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-light-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-label-lg text-light-on-surface">Bônus de ITBI / Registro</span>
                <span className="font-body text-body-sm text-on-warning-container">
                  ★ Bônus de ITBI permitido exclusivamente com financiamento Banco Caixa.
                </span>
              </div>
              <label
                className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 shrink-0 ${
                  values.table === 'caixa' ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  checked={values.itbiBonus && values.table === 'caixa'}
                  disabled={values.table !== 'caixa'}
                  onChange={(event) => setField('itbiBonus', event.target.checked)}
                  className="rounded border-light-outline text-light-primary focus:ring-light-primary"
                />
                <span className="font-body text-label-md text-light-on-surface font-medium">Bonificar ITBI</span>
              </label>
            </div>
          </div>
        </MontadorSection>

        <MontadorSection
          number={2}
          titleId="sec2-title"
          title="Seleção da Tabela de Pagamento Principal"
          description="Escolha a regra de pagamento aplicada na montagem automática da sequência por etapas."
        >
          <TableSelector value={values.table} onChange={handleTableChange} />
          <PaymentSection
            values={values}
            errors={errors}
            sim={sim}
            settings={lookups.caixaSettings}
            setField={setField}
            setSignal={setSignal}
          />
        </MontadorSection>

        <ScenariosSection
          scenarios={values.scenarios}
          error={errors.scenarios}
          onChange={(scenarios) => setField('scenarios', scenarios)}
          fromSimulation={scenarioFromSimulation}
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <ImagesSection images={values.images} onChange={(images) => setField('images', images)} />

          <MontadorSection number={5} titleId="sec5-title" title="Observações Adicionais para a Proposta">
            <label className="flex flex-col gap-1.5 flex-1">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Texto exibido no rodapé da proposta enviada ao cliente
              </span>
              <textarea
                rows={5}
                maxLength={2000}
                placeholder="Inclua condições especiais, validade da proposta, documentação necessária..."
                value={values.notes}
                onChange={(event) => setField('notes', event.target.value)}
                className="w-full flex-1 px-3 py-2.5 rounded-md border-light-outline-variant/60 bg-light-surface-container-low font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary"
              />
            </label>
          </MontadorSection>
        </div>

        {submitError && (
          <p role="alert" className="px-4 py-3 rounded-md bg-light-error-container text-light-on-error-container font-body text-body-sm">
            {submitError}
          </p>
        )}

        <footer className="p-4 rounded-xl bg-light-surface-container-lowest/90 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => navigate(LIST_PATH)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant/60 text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-variant/60 font-body text-label-md font-medium transition-colors"
          >
            Cancelar
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={() => setIsPreviewOpen(true)} className={outlineButtonClass}>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">picture_as_pdf</span>
              <span>Prévia de Impressão (PDF)</span>
            </button>
            <button type="submit" disabled={isBusy} className={`${solidButtonClass} px-5 py-2.5`}>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">check_circle</span>
              <span>{saving === 'generate' ? 'Gerando...' : 'Salvar e Gerar Proposta'}</span>
            </button>
          </div>
        </footer>
      </form>

      {isPreviewOpen && (
        <PrintPreview
          values={values}
          sim={sim}
          brokerName={brokerDisplayName(lookups.brokers.find((broker) => broker.id === values.brokerId)?.name ?? '')}
          onClose={() => setIsPreviewOpen(false)}
        />
      )}
    </main>
  )
}

export default MontadorPropostaPage
