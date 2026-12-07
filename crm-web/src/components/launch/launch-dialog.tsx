import { useState, type FormEvent } from 'react'
import DialogShell from '@/components/agenda/dialog-shell'
import { ApiError } from '@/services/api'
import { createLaunch, updateLaunch } from '@/services/launch.service'
import type { Launch, LaunchStatus } from '@/types/launch'
import {
  buildLaunchInput,
  emptyLaunchForm,
  LAUNCH_STATUS_LABEL,
  LAUNCH_STATUS_OPTIONS,
  launchToForm,
  validateLaunchForm,
  type LaunchFormErrors,
  type LaunchFormValues,
} from '@/utils/launch'
import {
  cancelButtonClass,
  errorTextClass,
  fieldClass,
  labelTextClass,
  submitButtonClass,
} from './launch-styles'

interface LaunchDialogProps {
  /** Lançamento a editar; sem ele, o modal cadastra um novo. */
  launch: Launch | null
  onClose: () => void
  onSaved: (launch: Launch, isNew: boolean) => void
}

function submitErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    return 'Já existe um lançamento com esse nome. Escolha outro nome.'
  }
  if (error instanceof ApiError && error.status === 400) {
    return 'A API recusou os dados. Confira as faixas (mínimo ≤ máximo), o progresso (0 a 100) e a URL da capa.'
  }
  return 'Não foi possível salvar o lançamento. Tente novamente.'
}

function FieldError({ message }: { message?: string }) {
  return message ? <span className={errorTextClass}>{message}</span> : null
}

/** Modal "Cadastrar Novo Lançamento" (modelo `novo_lan_amento_jpaiva_imob_gerencia`), também usado para editar. */
function LaunchDialog({ launch, onClose, onSaved }: LaunchDialogProps) {
  const isEditing = launch !== null
  const [values, setValues] = useState<LaunchFormValues>(() => (launch ? launchToForm(launch) : emptyLaunchForm()))
  const [errors, setErrors] = useState<LaunchFormErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  function setField<K extends keyof LaunchFormValues>(field: K, value: LaunchFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }))
    const range = field.startsWith('area') ? 'area' : field.startsWith('bedrooms') ? 'bedrooms' : field.startsWith('parking') ? 'parking' : null
    setErrors((current) => ({ ...current, [field]: undefined, ...(range ? { [range]: undefined } : {}) }))
  }

  function textInput(field: keyof LaunchFormValues) {
    return {
      value: values[field] as string,
      onChange: (event: { target: { value: string } }) => setField(field, event.target.value),
      'aria-invalid': Boolean(errors[field]),
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validation = validateLaunchForm(values)
    setErrors(validation)
    if (Object.keys(validation).length > 0) return

    const input = buildLaunchInput(values)
    setIsSaving(true)
    setSubmitError(null)
    try {
      const saved = launch ? await updateLaunch(launch.id, input) : await createLaunch(input)
      onSaved(saved, !isEditing)
    } catch (error) {
      setSubmitError(submitErrorMessage(error))
      setIsSaving(false)
    }
  }

  return (
    <DialogShell
      titleId="modal-lancamento-title"
      icon="apartment"
      title={isEditing ? 'Editar Lançamento' : 'Cadastrar Novo Lançamento'}
      description="Preencha os dados técnicos e comerciais do empreendimento para disponibilizá-lo no CRM e no portal do site."
      isBusy={isSaving}
      onClose={onClose}
      size="lg"
    >
      <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>Nome do Empreendimento *</span>
            <input
              type="text"
              placeholder="Ex: Residencial Vista Jardins"
              maxLength={200}
              {...textInput('name')}
              className={fieldClass(Boolean(errors.name))}
            />
            <FieldError message={errors.name} />
          </label>

          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>Status da Obra *</span>
            <select
              value={values.status}
              onChange={(event) => setField('status', event.target.value as LaunchStatus)}
              className={fieldClass(false)}
            >
              {LAUNCH_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>{LAUNCH_STATUS_LABEL[status]}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_4.5rem_1fr] gap-3">
          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>Bairro *</span>
            <input
              type="text"
              placeholder="Ex: Jardins"
              maxLength={120}
              {...textInput('neighborhood')}
              className={fieldClass(Boolean(errors.neighborhood))}
            />
            <FieldError message={errors.neighborhood} />
          </label>

          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>Cidade *</span>
            <input type="text" maxLength={120} {...textInput('city')} className={fieldClass(Boolean(errors.city))} />
            <FieldError message={errors.city} />
          </label>

          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>UF *</span>
            <input
              type="text"
              maxLength={2}
              {...textInput('state')}
              onChange={(event) => setField('state', event.target.value.toUpperCase())}
              className={`${fieldClass(Boolean(errors.state))} uppercase`}
            />
            <FieldError message={errors.state} />
          </label>

          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>Previsão de Entrega</span>
            <input
              type="text"
              placeholder="Ex: Dezembro de 2026"
              maxLength={60}
              {...textInput('deliveryForecast')}
              className={fieldClass(false)}
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className={labelTextClass}>Endereço Completo</span>
          <input
            type="text"
            placeholder="Ex: Alameda dos Bosques, 450"
            maxLength={300}
            {...textInput('address')}
            className={fieldClass(false)}
          />
        </label>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>Preço a partir de (R$)</span>
            <input
              type="number"
              min={0}
              placeholder="550000"
              {...textInput('priceFrom')}
              className={fieldClass(Boolean(errors.priceFrom), 'number')}
            />
            <FieldError message={errors.priceFrom} />
          </label>

          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>% Progresso Obra</span>
            <input
              type="number"
              min={0}
              max={100}
              {...textInput('constructionProgress')}
              className={fieldClass(Boolean(errors.constructionProgress), 'number')}
            />
            <FieldError message={errors.constructionProgress} />
          </label>

          <RangeField
            label="Metragem (m²)"
            minLabel="Metragem mínima"
            maxLabel="Metragem máxima"
            min={values.areaMin}
            max={values.areaMax}
            error={errors.area}
            onMin={(value) => setField('areaMin', value)}
            onMax={(value) => setField('areaMax', value)}
          />

          <RangeField
            label="Dormitórios"
            minLabel="Dormitórios mínimo"
            maxLabel="Dormitórios máximo"
            min={values.bedroomsMin}
            max={values.bedroomsMax}
            error={errors.bedrooms}
            onMin={(value) => setField('bedroomsMin', value)}
            onMax={(value) => setField('bedroomsMax', value)}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
          <RangeField
            label="Vagas"
            minLabel="Vagas mínimo"
            maxLabel="Vagas máximo"
            min={values.parkingMin}
            max={values.parkingMax}
            error={errors.parking}
            onMin={(value) => setField('parkingMin', value)}
            onMax={(value) => setField('parkingMax', value)}
          />
          <label className="sm:col-span-3 inline-flex items-center gap-2 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={values.isFeatured}
              onChange={(event) => setField('isFeatured', event.target.checked)}
              className="rounded border-light-outline-variant text-accent focus:ring-accent"
            />
            <span className="font-body text-body-sm text-light-on-surface">
              Marcar como <strong className="font-semibold">Destaque</strong> (aparece primeiro na lista)
            </span>
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className={labelTextClass}>Descrição do Empreendimento</span>
          <textarea
            rows={3}
            maxLength={4000}
            placeholder="Detalhes sobre a arquitetura, conceito, localização e acabamentos..."
            {...textInput('description')}
            className={fieldClass(false)}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className={labelTextClass}>URL da Imagem de Capa (CDN)</span>
          <input
            type="url"
            placeholder="https://..."
            maxLength={1000}
            {...textInput('coverImageUrl')}
            className={fieldClass(Boolean(errors.coverImageUrl), 'url')}
          />
          <FieldError message={errors.coverImageUrl} />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>Itens de Lazer (separados por vírgula)</span>
            <input
              type="text"
              placeholder="Piscina, Academia, Rooftop Lounge, Salão de Festas"
              {...textInput('amenities')}
              className={fieldClass(false, 'small')}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className={labelTextClass}>Diferenciais (separados por vírgula)</span>
            <input
              type="text"
              placeholder="Vaga demarcada, Varanda com churrasqueira"
              {...textInput('differentials')}
              className={fieldClass(false, 'small')}
            />
          </label>
        </div>

        {submitError && (
          <p role="alert" className="font-body text-body-sm text-light-error">{submitError}</p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-light-outline-variant/40">
          <button type="button" disabled={isSaving} onClick={onClose} className={cancelButtonClass}>
            Cancelar
          </button>
          <button type="submit" disabled={isSaving} className={submitButtonClass}>
            {isSaving ? 'Salvando...' : isEditing ? 'Salvar Alterações' : 'Cadastrar Lançamento'}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

interface RangeFieldProps {
  label: string
  minLabel: string
  maxLabel: string
  min: string
  max: string
  error?: string
  onMin: (value: string) => void
  onMax: (value: string) => void
}

/** Par mínimo–máximo do modelo (metragem, dormitórios, vagas). */
function RangeField({ label, minLabel, maxLabel, min, max, error, onMin, onMax }: RangeFieldProps) {
  const hasError = Boolean(error)
  return (
    <div className="flex flex-col gap-1">
      <span className={labelTextClass}>{label}</span>
      <div className="flex items-center gap-1.5">
        <input
          type="number"
          min={0}
          aria-label={minLabel}
          aria-invalid={hasError}
          value={min}
          onChange={(event) => onMin(event.target.value)}
          className={fieldClass(hasError, 'compact')}
        />
        <span className="font-body text-body-sm text-light-on-surface-variant">-</span>
        <input
          type="number"
          min={0}
          aria-label={maxLabel}
          aria-invalid={hasError}
          value={max}
          onChange={(event) => onMax(event.target.value)}
          className={fieldClass(hasError, 'compact')}
        />
      </div>
      {error && <span className={errorTextClass}>{error}</span>}
    </div>
  )
}

export default LaunchDialog
