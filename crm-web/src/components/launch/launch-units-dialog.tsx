import { useEffect, useState, type FormEvent } from 'react'
import DialogShell from '@/components/agenda/dialog-shell'
import { LoadErrorBanner, LoadingState } from '@/components/settings/load-state'
import { ApiError } from '@/services/api'
import {
  createLaunchUnit,
  deleteLaunchUnit,
  fetchLaunchUnits,
  updateLaunchUnitStatus,
} from '@/services/launch.service'
import type { Launch, LaunchUnit, LaunchUnitStatus, LaunchUnitSummary } from '@/types/launch'
import {
  formatPrice,
  parseOptionalNumber,
  soldPercent,
  summarizeUnits,
  UNIT_STATUS_LABEL,
  UNIT_STATUS_OPTIONS,
} from '@/utils/launch'
import {
  dangerIconButtonClass,
  errorTextClass,
  fieldClass,
  labelTextClass,
  submitButtonClass,
  UNIT_DOT_CLASS,
  UNIT_TILE_CLASS,
} from './launch-styles'

interface LaunchUnitsDialogProps {
  launch: Launch
  onClose: () => void
  /** Avisa a página para atualizar o resumo do espelho no cartão. */
  onSummaryChange: (launchId: string, summary: LaunchUnitSummary) => void
}

const areaFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

/** Espelho de vendas: unidades do lançamento por status, com troca de status, inclusão e exclusão. */
function LaunchUnitsDialog({ launch, onClose, onSummaryChange }: LaunchUnitsDialogProps) {
  const [units, setUnits] = useState<LaunchUnit[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [area, setArea] = useState('')
  const [price, setPrice] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)

  useEffect(() => {
    let isCancelled = false
    fetchLaunchUnits(launch.id)
      .then((loaded) => {
        if (isCancelled) return
        setUnits(loaded)
        setLoadError(false)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [launch.id, reloadKey])

  function applyUnits(next: LaunchUnit[]) {
    setUnits(next)
    onSummaryChange(launch.id, summarizeUnits(next))
  }

  async function handleStatus(unit: LaunchUnit, status: LaunchUnitStatus) {
    if (!units) return
    setBusyId(unit.id)
    setActionError(null)
    try {
      const updated = await updateLaunchUnitStatus(unit.id, status)
      applyUnits(units.map((item) => (item.id === updated.id ? updated : item)))
    } catch {
      setActionError(`Não foi possível alterar o status da unidade ${unit.code}.`)
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(unit: LaunchUnit) {
    if (!units || !window.confirm(`Excluir a unidade ${unit.code} do espelho de vendas?`)) return
    setBusyId(unit.id)
    setActionError(null)
    try {
      await deleteLaunchUnit(unit.id)
      applyUnits(units.filter((item) => item.id !== unit.id))
    } catch {
      setActionError(`Não foi possível excluir a unidade ${unit.code}.`)
    } finally {
      setBusyId(null)
    }
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!units) return
    if (!code.trim()) {
      setCodeError('Informe a identificação da unidade.')
      return
    }
    const parsedArea = parseOptionalNumber(area)
    const parsedPrice = parseOptionalNumber(price)
    if ((parsedArea !== null && !(parsedArea > 0)) || (parsedPrice !== null && !(parsedPrice >= 0))) {
      setActionError('Área deve ser maior que zero e preço não pode ser negativo.')
      return
    }

    setIsAdding(true)
    setActionError(null)
    try {
      const created = await createLaunchUnit({ launchId: launch.id, code: code.trim(), area: parsedArea, price: parsedPrice })
      applyUnits([...units, created].sort((a, b) => a.code.localeCompare(b.code, 'pt-BR', { numeric: true })))
      setCode('')
      setArea('')
      setPrice('')
    } catch (error) {
      setActionError(
        error instanceof ApiError && error.status === 409
          ? `Já existe a unidade "${code.trim()}" neste lançamento.`
          : 'Não foi possível incluir a unidade. Tente novamente.',
      )
    } finally {
      setIsAdding(false)
    }
  }

  const summary = summarizeUnits(units ?? [])

  return (
    <DialogShell
      titleId="modal-espelho-title"
      icon="grid_view"
      title={`Espelho de Vendas — ${launch.name}`}
      description={`${summary.sold}/${summary.total} vendidas (${soldPercent(summary)}%) · ${summary.available} disponíveis · ${summary.reserved} reservadas`}
      isBusy={isAdding || busyId !== null}
      onClose={onClose}
      size="lg"
    >
      {loadError && (
        <LoadErrorBanner message="Não foi possível carregar as unidades." onRetry={() => setReloadKey((key) => key + 1)} />
      )}
      {!units && !loadError && <LoadingState label="Carregando unidades..." />}

      {units && (
        <>
          {units.length === 0 ? (
            <p className="py-6 text-center font-body text-body-md text-light-on-surface-variant">
              Nenhuma unidade cadastrada. Inclua a primeira abaixo.
            </p>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {units.map((unit) => (
                <li
                  key={unit.id}
                  className={`rounded-lg border p-3 flex flex-col gap-2 ${UNIT_TILE_CLASS[unit.status]}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col min-w-0">
                      <span className="inline-flex items-center gap-1.5 font-body text-label-lg font-semibold text-light-on-surface">
                        <span className={`w-2 h-2 rounded-full ${UNIT_DOT_CLASS[unit.status]}`} aria-hidden="true" />
                        {unit.code}
                      </span>
                      <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                        {unit.area !== null ? `${areaFormatter.format(unit.area)} m²` : '— m²'}
                        {' · '}
                        {unit.price !== null ? formatPrice(unit.price) : 'sob consulta'}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Excluir unidade ${unit.code}`}
                      disabled={busyId !== null}
                      onClick={() => void handleDelete(unit)}
                      className={dangerIconButtonClass}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">delete</span>
                    </button>
                  </div>
                  <select
                    aria-label={`Status da unidade ${unit.code}`}
                    value={unit.status}
                    disabled={busyId !== null}
                    onChange={(event) => void handleStatus(unit, event.target.value as LaunchUnitStatus)}
                    className={`${fieldClass(false, 'small')} py-1.5`}
                  >
                    {UNIT_STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>{UNIT_STATUS_LABEL[status]}</option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          )}

          <form
            noValidate
            onSubmit={(event) => void handleAdd(event)}
            className="pt-3 border-t border-light-outline-variant/40 grid grid-cols-1 sm:grid-cols-[1.4fr_1fr_1.2fr_auto] gap-2.5 items-end"
          >
            <label className="flex flex-col gap-1">
              <span className={labelTextClass}>Unidade *</span>
              <input
                type="text"
                placeholder="Ex: Apto 1204"
                maxLength={30}
                value={code}
                aria-invalid={Boolean(codeError)}
                onChange={(event) => {
                  setCode(event.target.value)
                  setCodeError(null)
                }}
                className={fieldClass(Boolean(codeError), 'small')}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={labelTextClass}>Área (m²)</span>
              <input
                type="number"
                min={0}
                value={area}
                onChange={(event) => setArea(event.target.value)}
                className={fieldClass(false, 'compact')}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={labelTextClass}>Preço (R$)</span>
              <input
                type="number"
                min={0}
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className={fieldClass(false, 'compact')}
              />
            </label>
            <button type="submit" disabled={isAdding} className={`${submitButtonClass} inline-flex items-center gap-1`}>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>
              {isAdding ? 'Incluindo...' : 'Incluir'}
            </button>
            {codeError && <span className={`${errorTextClass} sm:col-span-4`}>{codeError}</span>}
          </form>
        </>
      )}

      {actionError && (
        <p role="alert" className="font-body text-body-sm text-light-error">{actionError}</p>
      )}
    </DialogShell>
  )
}

export default LaunchUnitsDialog
