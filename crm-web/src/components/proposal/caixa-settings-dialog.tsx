import { useEffect, useState, type FormEvent } from 'react'
import DialogShell from '@/components/agenda/dialog-shell'
import { fetchCaixaSettings, updateCaixaSettings } from '@/services/proposal.service'
import type { CaixaSettings, CaixaSettingsInput, McmvBand } from '@/types/caixa-settings'
import { maskMoney, moneyInputValue, nextKey, parseMoney, parsePercent } from '@/utils/proposal'
import { montadorErrorClass, montadorLabelClass, primaryButtonClass, secondaryButtonClass } from './proposal-styles'

// "Parâmetros Caixa (Gerente)": taxas, percentuais e faixas do MCMV usados pelo montador de propostas.

interface CaixaSettingsDialogProps {
  onClose: () => void
  onSaved: (settings: CaixaSettings) => void
}

interface BandForm {
  key: string
  name: string
  maxIncome: string
  propertyCeiling: string
  maxFinancing: string
  annualRate: string
  maxTermMonths: string
}

interface SettingsForm {
  pricePercent: string
  sacPercent: string
  sbpeAnnualRate: string
  sbpeMaxTermMonths: string
  constructionMonthlyRate: string
  postConstructionMonthlyRate: string
  defaultFinancedPercent: string
  maxIncomeCommitment: string
  bands: BandForm[]
}

const numberText = (value: number) => String(value).replace('.', ',')

function toForm(settings: CaixaSettings): SettingsForm {
  return {
    pricePercent: numberText(settings.pricePercent),
    sacPercent: numberText(settings.sacPercent),
    sbpeAnnualRate: numberText(settings.sbpeAnnualRate),
    sbpeMaxTermMonths: String(settings.sbpeMaxTermMonths),
    constructionMonthlyRate: numberText(settings.constructionMonthlyRate),
    postConstructionMonthlyRate: numberText(settings.postConstructionMonthlyRate),
    defaultFinancedPercent: numberText(settings.defaultFinancedPercent),
    maxIncomeCommitment: numberText(settings.maxIncomeCommitment),
    bands: settings.mcmvBands.map(toBandForm),
  }
}

function toBandForm(band: McmvBand): BandForm {
  return {
    key: nextKey('faixa'),
    name: band.name,
    maxIncome: moneyInputValue(band.maxIncome),
    propertyCeiling: moneyInputValue(band.propertyCeiling),
    maxFinancing: band.maxFinancing === null ? '' : moneyInputValue(band.maxFinancing),
    annualRate: numberText(band.annualRate),
    maxTermMonths: String(band.maxTermMonths),
  }
}

const isPercent = (value: string) => value.trim() !== '' && parsePercent(value) > 0 && parsePercent(value) <= 100
const isRate = (value: string) => value.trim() !== '' && parsePercent(value) >= 0 && parsePercent(value) <= 100
const isTerm = (value: string) => Number.isInteger(Number(value)) && Number(value) > 0 && Number(value) <= 600

/** Mesmas regras da API (CaixaSettings.Update), para o usuário ver o erro antes de salvar. */
function validate(form: SettingsForm): string | null {
  const percents = [form.pricePercent, form.sacPercent, form.defaultFinancedPercent, form.maxIncomeCommitment]
  if (!percents.every(isPercent)) return 'Os percentuais devem estar entre 0 e 100%.'
  if (![form.sbpeAnnualRate, form.constructionMonthlyRate, form.postConstructionMonthlyRate].every(isRate)) {
    return 'As taxas devem estar entre 0 e 100%.'
  }
  if (!isTerm(form.sbpeMaxTermMonths)) return 'O prazo do SBPE deve ser de 1 a 600 meses.'
  if (form.bands.length === 0) return 'Cadastre ao menos uma faixa do MCMV.'
  for (const band of form.bands) {
    const label = band.name.trim() || 'Faixa sem nome'
    if (!band.name.trim()) return 'Toda faixa do MCMV precisa de nome.'
    if (parseMoney(band.maxIncome) <= 0 || parseMoney(band.propertyCeiling) <= 0) {
      return `${label}: informe a renda máxima e o teto do imóvel.`
    }
    if (!isRate(band.annualRate) || !isTerm(band.maxTermMonths)) return `${label}: confira a taxa e o prazo.`
  }
  const incomes = form.bands.map((band) => parseMoney(band.maxIncome))
  if (new Set(incomes).size !== incomes.length) return 'Duas faixas do MCMV não podem ter a mesma renda máxima.'
  return null
}

function toInput(form: SettingsForm): CaixaSettingsInput {
  return {
    pricePercent: parsePercent(form.pricePercent),
    sacPercent: parsePercent(form.sacPercent),
    sbpeAnnualRate: parsePercent(form.sbpeAnnualRate),
    sbpeMaxTermMonths: Number(form.sbpeMaxTermMonths),
    constructionMonthlyRate: parsePercent(form.constructionMonthlyRate),
    postConstructionMonthlyRate: parsePercent(form.postConstructionMonthlyRate),
    defaultFinancedPercent: parsePercent(form.defaultFinancedPercent),
    maxIncomeCommitment: parsePercent(form.maxIncomeCommitment),
    mcmvBands: form.bands.map((band) => ({
      name: band.name.trim(),
      maxIncome: parseMoney(band.maxIncome),
      propertyCeiling: parseMoney(band.propertyCeiling),
      maxFinancing: band.maxFinancing.trim() ? parseMoney(band.maxFinancing) : null,
      annualRate: parsePercent(band.annualRate),
      maxTermMonths: Number(band.maxTermMonths),
    })),
  }
}

const inputClass =
  'w-full px-2.5 py-1.5 rounded-md border-light-outline-variant/60 bg-light-surface-container-low font-mono text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary'

type GeneralField = Exclude<keyof SettingsForm, 'bands'>

const GENERAL_FIELDS: { field: GeneralField; label: string; hint: string }[] = [
  { field: 'pricePercent', label: '% financiado no Price', hint: 'da avaliação' },
  { field: 'sacPercent', label: '% financiado no SAC', hint: 'da avaliação' },
  { field: 'sbpeAnnualRate', label: 'Taxa SBPE (% a.a.)', hint: 'efetiva' },
  { field: 'sbpeMaxTermMonths', label: 'Prazo SBPE (meses)', hint: 'máximo' },
  { field: 'constructionMonthlyRate', label: 'Correção na obra (% a.m.)', hint: 'parcelas da entrada' },
  { field: 'postConstructionMonthlyRate', label: 'Correção pós-obra (% a.m.)', hint: 'parcelas da entrada' },
  { field: 'defaultFinancedPercent', label: '% nas chaves (Direta/Especial)', hint: 'sugestão inicial' },
  { field: 'maxIncomeCommitment', label: 'Comprometimento de renda (%)', hint: 'alerta da parcela' },
]

function CaixaSettingsDialog({ onClose, onSaved }: CaixaSettingsDialogProps) {
  const [form, setForm] = useState<SettingsForm | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    let isCancelled = false
    fetchCaixaSettings()
      .then((settings) => {
        if (!isCancelled) setForm(toForm(settings))
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [])

  function setGeneral(field: GeneralField, value: string) {
    setForm((current) => current && { ...current, [field]: value })
  }

  function setBand(key: string, patch: Partial<BandForm>) {
    setForm((current) => current && {
      ...current,
      bands: current.bands.map((band) => (band.key === key ? { ...band, ...patch } : band)),
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form) return
    const message = validate(form)
    setError(message)
    if (message) return
    setIsSaving(true)
    try {
      onSaved(await updateCaixaSettings(toInput(form)))
    } catch {
      setError('Não foi possível salvar os parâmetros. Confira os valores e tente novamente.')
      setIsSaving(false)
    }
  }

  return (
    <DialogShell
      titleId="caixa-settings-title"
      icon="tune"
      title="Parâmetros Caixa"
      description="Percentuais, taxas e faixas do MCMV usados no enquadramento e na simulação do montador de propostas."
      isBusy={isSaving}
      onClose={onClose}
      size="xl"
    >
      {loadError && <p role="alert" className={montadorErrorClass}>Não foi possível carregar os parâmetros.</p>}
      {!form && !loadError && <p className="font-body text-body-sm text-light-on-surface-variant">Carregando...</p>}
      {form && (
        <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-5">
          <fieldset className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <legend className="sr-only">Parâmetros gerais</legend>
            {GENERAL_FIELDS.map(({ field, label, hint }) => (
              <label key={field} className="flex flex-col gap-1">
                <span className={montadorLabelClass}>{label}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={form[field]}
                  onChange={(event) => setGeneral(field, event.target.value)}
                  className={inputClass}
                />
                <span className="font-body text-label-sm text-light-on-surface-variant">{hint}</span>
              </label>
            ))}
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="font-headline text-title-md text-light-on-surface mb-2">Faixas do Minha Casa Minha Vida</legend>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr className="font-body text-label-sm text-light-on-surface-variant">
                    <th className="px-1.5 py-1 font-medium">Faixa</th>
                    <th className="px-1.5 py-1 font-medium">Renda máx. (R$)</th>
                    <th className="px-1.5 py-1 font-medium">Teto do imóvel (R$)</th>
                    <th className="px-1.5 py-1 font-medium">Teto financ. (R$)</th>
                    <th className="px-1.5 py-1 font-medium">Taxa (% a.a.)</th>
                    <th className="px-1.5 py-1 font-medium">Prazo (meses)</th>
                    <th className="px-1.5 py-1"><span className="sr-only">Ações</span></th>
                  </tr>
                </thead>
                <tbody>
                  {form.bands.map((band) => (
                    <tr key={band.key}>
                      <td className="px-1.5 py-1">
                        <input aria-label="Nome da faixa" value={band.name} maxLength={80} onChange={(event) => setBand(band.key, { name: event.target.value })} className={`${inputClass} font-body`} />
                      </td>
                      <td className="px-1.5 py-1">
                        <input aria-label={`Renda máxima da ${band.name}`} inputMode="numeric" value={band.maxIncome} onChange={(event) => setBand(band.key, { maxIncome: maskMoney(event.target.value) })} className={inputClass} />
                      </td>
                      <td className="px-1.5 py-1">
                        <input aria-label={`Teto do imóvel da ${band.name}`} inputMode="numeric" value={band.propertyCeiling} onChange={(event) => setBand(band.key, { propertyCeiling: maskMoney(event.target.value) })} className={inputClass} />
                      </td>
                      <td className="px-1.5 py-1">
                        <input aria-label={`Teto do financiamento da ${band.name}`} inputMode="numeric" placeholder="sem teto" value={band.maxFinancing} onChange={(event) => setBand(band.key, { maxFinancing: maskMoney(event.target.value) })} className={inputClass} />
                      </td>
                      <td className="px-1.5 py-1">
                        <input aria-label={`Taxa anual da ${band.name}`} inputMode="decimal" value={band.annualRate} onChange={(event) => setBand(band.key, { annualRate: event.target.value })} className={inputClass} />
                      </td>
                      <td className="px-1.5 py-1">
                        <input aria-label={`Prazo da ${band.name}`} inputMode="numeric" value={band.maxTermMonths} onChange={(event) => setBand(band.key, { maxTermMonths: event.target.value.replace(/\D/g, '') })} className={inputClass} />
                      </td>
                      <td className="px-1.5 py-1 text-right">
                        <button
                          type="button"
                          aria-label={`Remover ${band.name || 'faixa'}`}
                          onClick={() => setForm((current) => current && { ...current, bands: current.bands.filter((item) => item.key !== band.key) })}
                          className="p-1 rounded-md text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/60"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">delete</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() => setForm((current) => current && {
                ...current,
                bands: [...current.bands, { key: nextKey('faixa'), name: '', maxIncome: '', propertyCeiling: '', maxFinancing: '', annualRate: '', maxTermMonths: '420' }],
              })}
              className="self-start inline-flex items-center gap-1 font-body text-label-md text-light-primary hover:underline"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">add</span>
              Adicionar faixa
            </button>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              O cliente entra na primeira faixa cuja renda máxima cobre a renda informada; a avaliação precisa caber no teto
              do imóvel. Sem faixa, o montador avisa e simula pelo SBPE.
            </p>
          </fieldset>

          {error && <p role="alert" className={montadorErrorClass}>{error}</p>}

          <div className="flex justify-end gap-2.5">
            <button type="button" disabled={isSaving} onClick={onClose} className={secondaryButtonClass}>Cancelar</button>
            <button type="submit" disabled={isSaving} className={primaryButtonClass}>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">save</span>
              <span>{isSaving ? 'Salvando...' : 'Salvar Parâmetros'}</span>
            </button>
          </div>
        </form>
      )}
    </DialogShell>
  )
}

export default CaixaSettingsDialog
