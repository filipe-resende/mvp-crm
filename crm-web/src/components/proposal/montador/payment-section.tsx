import type { ReactNode } from 'react'
import type { CaixaSettings } from '@/types/caixa-settings'
import type { AmortizationSystem, InstallmentStart } from '@/types/proposal'
import { montadorErrorClass, montadorFieldClass, montadorLabelClass } from '@/components/proposal/proposal-styles'
import { RequiredMark } from '@/components/proposal/montador-parts'
import { formatMoney, maskMoney, type MontadorFormErrors, type MontadorFormValues, type SignalForm } from '@/utils/proposal'
import { monthLabel, type SimulationResult } from '@/utils/proposal-simulation'

// Seção 2 do modelo corretores/montador_de_propostas_...: tudo abaixo dos 3 cartões de tabela.

type SetField = <K extends keyof MontadorFormValues>(field: K, value: MontadorFormValues[K]) => void

interface PaymentSectionProps {
  values: MontadorFormValues
  errors: MontadorFormErrors
  sim: SimulationResult
  settings: CaixaSettings
  setField: SetField
  setSignal: (index: number, patch: Partial<SignalForm>) => void
}

const moneyFieldClass = (hasError = false) =>
  montadorFieldClass(hasError, 'bg-light-surface-container-lowest font-mono tabular-nums')
const smallFieldClass =
  'w-full px-2.5 py-1.5 rounded-sm border-light-outline-variant/60 bg-light-surface-container-low font-mono text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary'
const blockClass = 'p-4 rounded-lg bg-light-surface-container-low/80 border border-light-outline-variant/50 flex flex-col gap-3'
const percentFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const pct = (value: number) => `${percentFormatter.format(value)}%`

function FieldError({ message }: { message?: string }) {
  return message ? <span className={montadorErrorClass}>{message}</span> : null
}

function Stat({ label, children, tone = 'default' }: { label: string; children: ReactNode; tone?: 'default' | 'warning' }) {
  return (
    <div>
      <span className={`block ${tone === 'warning' ? 'text-on-warning-container/90' : 'text-light-on-surface-variant'}`}>{label}</span>
      <strong className={`font-mono ${tone === 'warning' ? 'text-on-warning-container' : 'text-light-on-surface'}`}>{children}</strong>
    </div>
  )
}

/** Botões segmentados (MCMV/SBPE, Price/SAC). */
function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex gap-1.5 p-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className={`flex-1 px-3 py-1.5 rounded-sm font-body text-label-md transition-colors ${
            option.value === value
              ? 'bg-light-primary text-light-on-primary font-semibold'
              : 'text-light-on-surface-variant hover:text-light-on-surface'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function AmortizationCard({ system, isSelected, title, description, amount, onSelect }: {
  system: AmortizationSystem
  isSelected: boolean
  title: string
  description: string
  amount: number
  onSelect: (system: AmortizationSystem) => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={isSelected}
      onClick={() => onSelect(system)}
      className={`text-left p-3.5 rounded-lg flex items-center justify-between gap-3 transition-colors ${
        isSelected
          ? 'bg-light-surface-container-lowest border-2 border-light-primary shadow-sm'
          : 'bg-light-surface-container-lowest/70 border border-light-outline-variant/60 hover:border-light-primary/60'
      }`}
    >
      <div className="flex flex-col gap-0.5">
        <span className={`font-headline text-title-md ${isSelected ? 'text-light-primary' : 'text-light-on-surface'}`}>{title}</span>
        <span className="font-body text-body-sm text-light-on-surface-variant">
          {description}: <strong className="font-mono text-light-on-surface">{formatMoney(amount)}</strong>
        </span>
      </div>
      <span
        className={`material-symbols-outlined text-title-lg ${isSelected ? 'text-light-primary icon-filled' : 'text-light-outline'}`}
        aria-hidden="true"
      >
        {isSelected ? 'check_circle' : 'radio_button_unchecked'}
      </span>
    </button>
  )
}

const START_OPTIONS: { value: InstallmentStart; label: string }[] = [
  { value: 'auto', label: 'Auto (30d pós sinal)' },
  { value: 'contrato', label: 'Mês seguinte ao contrato' },
  { value: 'personalizada', label: 'Data personalizada' },
]

function PaymentSection({ values, errors, sim, settings, setField, setSignal }: PaymentSectionProps) {
  const isCaixa = values.table === 'caixa'
  const framing = sim.framing
  const count = Number.parseInt(values.installmentCount, 10) || 0
  const lastSignal = sim.lastSignalMonth

  return (
    <>
      {isCaixa ? (
        <>
          {/* Regra de Amortização & Financiamento */}
          <div className={blockClass}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col">
                <span className="font-headline text-title-md text-light-on-surface">Regra de Amortização &amp; Financiamento</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Opção de Financiamento Caixa: {settings.pricePercent}% Price ou {settings.sacPercent}% SAC
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm font-semibold">
                Entrada Total = Valor de Venda − Financiamento
              </span>
            </div>
            <div role="radiogroup" aria-label="Regra de amortização" className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <AmortizationCard
                system="price"
                isSelected={values.amortization === 'price'}
                title={`${settings.pricePercent}% PRICE`}
                description={`Parcelas Fixas, Financia ${settings.pricePercent}%`}
                amount={sim.priceFinancing}
                onSelect={(system) => setField('amortization', system)}
              />
              <AmortizationCard
                system="sac"
                isSelected={values.amortization === 'sac'}
                title={`${settings.sacPercent}% SAC`}
                description={`Menor Entrada, Financia ${settings.sacPercent}%`}
                amount={sim.sacFinancing}
                onSelect={(system) => setField('amortization', system)}
              />
            </div>
          </div>

          {/* Uso Interno de Montagem — Renda & Avaliação */}
          <div className="p-4 rounded-lg bg-warning-container/30 border border-warning/40 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-headline text-title-md text-light-on-surface">Uso Interno de Montagem — Renda &amp; Avaliação do Imóvel</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-body text-label-sm font-semibold">
                <span className="material-symbols-outlined text-body-sm" aria-hidden="true">lock</span>
                <span>Estes 2 campos NÃO constam no documento final enviado ao cliente</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div className="flex flex-col gap-1.5">
                <span className={montadorLabelClass}>Programa de Financiamento <RequiredMark /></span>
                <Segmented
                  label="Programa de financiamento"
                  value={values.program}
                  options={[{ value: 'mcmv', label: 'MCMV' }, { value: 'sbpe', label: 'SBPE' }]}
                  onChange={(program) => setField('program', program)}
                />
              </div>
              <label className="flex flex-col gap-1.5">
                <span className={montadorLabelClass}>Renda do Cliente (R$) <RequiredMark /></span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0,00"
                  value={values.clientIncome}
                  aria-invalid={Boolean(errors.clientIncome)}
                  onChange={(event) => setField('clientIncome', maskMoney(event.target.value))}
                  className={moneyFieldClass(Boolean(errors.clientIncome))}
                />
                <FieldError message={errors.clientIncome} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={montadorLabelClass}>Valor de Avaliação do Imóvel (R$) <RequiredMark /></span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0,00"
                  value={values.appraisalValue}
                  aria-invalid={Boolean(errors.appraisalValue)}
                  onChange={(event) => setField('appraisalValue', maskMoney(event.target.value))}
                  className={moneyFieldClass(Boolean(errors.appraisalValue))}
                />
                <FieldError message={errors.appraisalValue} />
              </label>
              <div className="p-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 flex flex-col">
                <span className="font-body text-label-sm text-light-on-surface-variant">% Financiamento na Avaliação</span>
                <span className="font-mono text-title-md text-light-primary font-bold tabular-nums">{formatMoney(sim.financingByPercent)}</span>
                <span className="font-body text-body-sm text-light-on-surface-variant">Padrão Caixa: {pct(sim.financingPercent)}</span>
              </div>
            </div>

            {framing && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-body text-label-sm uppercase tracking-wide text-light-primary font-semibold">Enquadramento Automático Caixa</span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-body text-label-sm font-semibold ${
                        framing.eligible
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-error-container text-light-on-error-container'
                      }`}
                    >
                      {framing.eligible ? 'Elegível' : 'Não elegível'}
                    </span>
                  </div>
                  <span className="font-headline text-title-md text-light-on-surface">{framing.label}</span>
                  {framing.reason && <span className="font-body text-body-sm text-light-error">{framing.reason}</span>}
                  <div className="grid grid-cols-3 gap-2 pt-1 border-t border-light-outline-variant/40 text-body-sm">
                    <Stat label="Taxa Anual">
                      ~{pct(framing.annualRate)} a.a. (~{percentFormatter.format(framing.monthlyRate * 100)}% a.m.)
                    </Stat>
                    <Stat label="Prazo">até {framing.maxTermMonths} meses</Stat>
                    <Stat label="Teto do imóvel">{framing.propertyCeiling ? formatMoney(framing.propertyCeiling) : 'Sem teto'}</Stat>
                  </div>
                  {sim.incomeCommitment !== null && (
                    <span
                      className={`font-body text-body-sm ${
                        sim.incomeCommitment > settings.maxIncomeCommitment ? 'text-light-error font-medium' : 'text-light-on-surface-variant'
                      }`}
                    >
                      Comprometimento da renda com a parcela pós-chave: {pct(Math.round(sim.incomeCommitment * 10) / 10)}{' '}
                      (limite {pct(settings.maxIncomeCommitment)})
                    </span>
                  )}
                </div>

                {sim.capApplied ? (
                  <div className="p-3.5 rounded-lg bg-warning-container/60 border border-warning/50 flex flex-col gap-2">
                    <div className="flex items-center gap-1.5 text-on-warning-container">
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">warning</span>
                      <span className="font-headline text-title-md">Teto de Financiamento do MCMV Aplicado</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 border-t border-warning/30 text-body-sm">
                      <Stat tone="warning" label="Pela % avaliação">{formatMoney(sim.financingByPercent)}</Stat>
                      <Stat tone="warning" label="No teto MCMV">{formatMoney(sim.financingCap ?? 0)}</Stat>
                      <Stat tone="warning" label="Entrada Total">{formatMoney(sim.downPayment)}</Stat>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 flex flex-col gap-2">
                    <span className="font-headline text-title-md text-light-on-surface">Financiamento pela % da avaliação</span>
                    <div className="grid grid-cols-3 gap-2 pt-1 border-t border-light-outline-variant/40 text-body-sm">
                      <Stat label="Financiamento">{formatMoney(sim.financing)}</Stat>
                      <Stat label="Teto da faixa">{sim.financingCap ? formatMoney(sim.financingCap) : 'Sem teto'}</Stat>
                      <Stat label="Entrada Total">{formatMoney(sim.downPayment)}</Stat>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        // Direta / Especial: o modelo só detalha a Caixa; aqui o saldo pago na entrega das chaves é um % da venda.
        <div className={blockClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col">
              <span className="font-headline text-title-md text-light-on-surface">Saldo na Entrega das Chaves</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {values.table === 'direta'
                  ? 'Financiamento direto com a construtora: parcelas da entrada com correção mensal.'
                  : 'Condição promocional: parcelas da entrada fixas, sem correção.'}
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm font-semibold">
              Entrada Total = Valor de Venda − Saldo nas Chaves
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <label className="flex flex-col gap-1.5">
              <span className={montadorLabelClass}>% do Valor de Venda Pago nas Chaves <RequiredMark /></span>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={values.financedPercent}
                aria-invalid={Boolean(errors.financedPercent)}
                onChange={(event) => setField('financedPercent', event.target.value)}
                className={moneyFieldClass(Boolean(errors.financedPercent))}
              />
              <FieldError message={errors.financedPercent} />
            </label>
            <div className="p-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 flex flex-col">
              <span className="font-body text-label-sm text-light-on-surface-variant">Saldo nas chaves</span>
              <span className="font-mono text-title-md text-light-primary font-bold tabular-nums">{formatMoney(sim.financing)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Ato, Previsão de Entrega & Resumo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        <label className="flex flex-col gap-1.5">
          <span className={montadorLabelClass}>Valor de Ato no Contrato (R$)</span>
          <input
            type="text"
            inputMode="numeric"
            placeholder="0,00"
            value={values.actValue}
            aria-invalid={Boolean(errors.actValue)}
            onChange={(event) => setField('actValue', maskMoney(event.target.value))}
            className={montadorFieldClass(Boolean(errors.actValue), 'bg-light-surface-container-low font-mono')}
          />
          <FieldError message={errors.actValue} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={montadorLabelClass}>Previsão de Entrega (Ano/Mês)</span>
          <input
            type="month"
            value={values.deliveryForecast}
            onChange={(event) => setField('deliveryForecast', event.target.value)}
            className={montadorFieldClass(false, 'bg-light-surface-container-low font-mono')}
          />
        </label>
        <div className="p-3 rounded-md bg-light-surface-variant/60 border border-light-outline-variant/60 flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="font-body text-label-sm uppercase text-light-on-surface-variant">Resumo Entrada / Financiamento</span>
            <span className="font-mono text-title-md text-light-primary font-bold">Entrada: {formatMoney(sim.downPayment)}</span>
          </div>
          <div className="text-right">
            <span className="font-body text-body-sm text-light-on-surface-variant block">{isCaixa ? 'Financiamento' : 'Nas chaves'}</span>
            <span className="font-mono text-title-md text-light-on-surface font-semibold">Fin.: {formatMoney(sim.financing)}</span>
          </div>
        </div>
      </div>

      {/* Sinais em até 3 parcelas */}
      <div className={blockClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-headline text-title-md text-light-on-surface">Sinais em até 3 parcelas</span>
          <span className="font-body text-body-sm text-light-primary font-medium">
            Total de sinais: <strong className="font-mono">{formatMoney(sim.signalsTotal)}</strong> • Início do parcelamento da entrada:{' '}
            <strong>{monthLabel(sim.installmentStartMonth)}</strong>
            {values.installmentStart === 'auto' && lastSignal && <> (30 dias após o último sinal ({monthLabel(lastSignal)}))</>}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {values.signals.map((signal, index) => (
            <div key={index} className="p-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="font-headline text-label-lg text-light-on-surface">Sinal {index + 1}</span>
                <label className="inline-flex items-center gap-1.5 text-body-sm text-light-on-surface-variant cursor-pointer">
                  <input
                    type="checkbox"
                    checked={signal.annual}
                    onChange={(event) => setSignal(index, { annual: event.target.checked })}
                    className="rounded border-light-outline text-light-primary focus:ring-light-primary"
                  />
                  <span>Anual / Intermediária</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">Valor (R$)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0,00"
                    value={signal.value}
                    onChange={(event) => setSignal(index, { value: maskMoney(event.target.value) })}
                    className={smallFieldClass}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">Mês / Ano</span>
                  <input
                    type="month"
                    value={signal.month}
                    onChange={(event) => setSignal(index, { month: event.target.value })}
                    className={smallFieldClass}
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
        <FieldError message={errors.signals} />
      </div>

      {/* Parcelamento da Entrada Diluída em até 84x */}
      <div className="p-4 rounded-lg bg-light-surface-container-low/80 border border-light-outline-variant/50 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col">
            <span className="font-headline text-title-md text-light-on-surface">Parcelamento da Entrada Diluída em até 84x</span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Saldo a diluir: <strong className="font-mono text-light-on-surface">{formatMoney(Math.max(sim.balanceToDilute, 0))}</strong>
              {sim.hasCorrection ? (
                <>
                  {' '}• Durante Obra: <strong>{pct(sim.constructionRate)} a.m.</strong> • Pós-Obra: <strong>{pct(sim.postConstructionRate)} a.m.</strong>
                </>
              ) : (
                <> • Sem correção (parcelas fixas)</>
              )}
            </span>
          </div>
          <div className="px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary text-right">
            <span className="font-headline text-title-lg block tabular-nums">{count || '—'}x de {formatMoney(sim.installment)}</span>
            {sim.hasCorrection && <span className="font-body text-body-sm opacity-90">Sem correção: {formatMoney(sim.installmentFlat)}/mês</span>}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className={montadorLabelClass}>Prazo Total (até 84x)</span>
            <input
              type="number"
              min={1}
              max={84}
              value={values.installmentCount}
              aria-invalid={Boolean(errors.installmentCount)}
              onChange={(event) => setField('installmentCount', event.target.value)}
              className={moneyFieldClass(Boolean(errors.installmentCount))}
            />
            <FieldError message={errors.installmentCount} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={montadorLabelClass}>
              Meses de Obra{sim.hasCorrection ? ` (${pct(sim.constructionRate)} a.m.)` : ''}
            </span>
            <input
              type="number"
              min={0}
              max={84}
              value={values.constructionMonths}
              aria-invalid={Boolean(errors.constructionMonths)}
              onChange={(event) => setField('constructionMonths', event.target.value)}
              className={moneyFieldClass(Boolean(errors.constructionMonths))}
            />
            {sim.suggestedConstructionMonths !== null && String(sim.suggestedConstructionMonths) !== values.constructionMonths && (
              <button
                type="button"
                onClick={() => setField('constructionMonths', String(sim.suggestedConstructionMonths))}
                className="self-start font-body text-label-sm text-light-primary hover:underline"
              >
                Pela previsão de entrega: {sim.suggestedConstructionMonths} meses (usar)
              </button>
            )}
            <FieldError message={errors.constructionMonths} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={montadorLabelClass}>Início do Parcelamento</span>
            <select
              value={values.installmentStart}
              onChange={(event) => setField('installmentStart', event.target.value as InstallmentStart)}
              className={montadorFieldClass(false, 'bg-light-surface-container-lowest font-body')}
            >
              {START_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {values.installmentStart === 'personalizada' && (
              <input
                type="month"
                aria-label="Mês de início do parcelamento"
                value={values.installmentStartMonth}
                aria-invalid={Boolean(errors.installmentStartMonth)}
                onChange={(event) => setField('installmentStartMonth', event.target.value)}
                className={moneyFieldClass(Boolean(errors.installmentStartMonth))}
              />
            )}
            <FieldError message={errors.installmentStartMonth} />
          </label>
        </div>
      </div>

      {/* Parcela Pós-Chave Estimada no Financiamento Caixa */}
      {isCaixa && (
        <div className="p-4 rounded-lg bg-light-surface-variant/55 border border-light-outline-variant/60 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="font-headline text-title-md text-light-on-surface">Parcela Pós-Chave Estimada no Financiamento Caixa</span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Price: <strong className="font-mono text-light-on-surface">~{formatMoney(sim.postKeyPrice)}</strong> • 1ª SAC:{' '}
              <strong className="font-mono text-light-on-surface">~{formatMoney(sim.postKeySacFirst)}</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              label="Sistema da parcela pós-chave"
              value={values.amortization}
              options={[
                { value: 'price', label: 'Tabela Price (Fixa)' },
                { value: 'sac', label: 'Tabela SAC (Decrescente)' },
              ]}
              onChange={(system) => setField('amortization', system)}
            />
            <div className="px-3.5 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 text-right">
              <span className="font-body text-label-sm text-light-on-surface-variant block">
                Parcela Pós-Chave ({values.amortization === 'price' ? 'Price' : 'SAC'})
              </span>
              <span className="font-headline text-title-lg text-light-primary tabular-nums">~{formatMoney(sim.postKeyInstallment)}</span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default PaymentSection
