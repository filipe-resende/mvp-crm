import { useState } from 'react'
import type { Launch } from '@/types/launch'
import {
  formatLocation,
  formatPrice,
  formatRange,
  LAUNCH_STATUS_LABEL,
  soldPercent,
} from '@/utils/launch'
import { cardClass, dangerIconButtonClass, iconButtonClass, UNIT_DOT_CLASS, UNIT_TEXT_CLASS } from './launch-styles'

interface LaunchCardProps {
  launch: Launch
  isBusy: boolean
  onOpenUnits: (launch: Launch) => void
  onEdit: (launch: Launch) => void
  onDelete: (launch: Launch) => void
}

function SpecBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-light-surface-container-low p-2.5 text-center flex flex-col gap-0.5">
      <span className="font-body text-label-sm text-light-on-surface-variant">{label}</span>
      <span className="font-mono text-label-md font-semibold text-light-on-surface tabular-nums">{value}</span>
    </div>
  )
}

/** Obras em andamento mostram o percentual concluído junto ao status. */
function statusBadgeText(launch: Launch): string {
  const label = LAUNCH_STATUS_LABEL[launch.status]
  return launch.status === 'em-construcao' || launch.status === 'fase-final'
    ? `${label} · ${launch.constructionProgress}%`
    : label
}

/** Cartão do empreendimento, reproduzindo o modelo `lan_amentos_jpaiva_imob_gerencia`. */
function LaunchCard({ launch, isBusy, onOpenUnits, onEdit, onDelete }: LaunchCardProps) {
  const [hasImageError, setHasImageError] = useState(false)
  const { units } = launch
  const percent = soldPercent(units)
  const showImage = Boolean(launch.coverImageUrl) && !hasImageError

  return (
    <article className={cardClass}>
      <div className="relative h-48 overflow-hidden shrink-0 bg-light-primary-container">
        {showImage ? (
          <img
            src={launch.coverImageUrl ?? undefined}
            alt={`Fachada do ${launch.name}`}
            loading="lazy"
            onError={() => setHasImageError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-light-on-primary-container">
            <span className="material-symbols-outlined text-[64px]" aria-hidden="true">apartment</span>
          </div>
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-dark-surface/85 via-dark-surface/20 to-dark-surface/40"
        />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="px-2.5 py-1 rounded-md bg-dark-surface/80 text-dark-on-surface font-body text-label-sm font-semibold uppercase tracking-wide">
            {statusBadgeText(launch)}
          </span>
          {launch.isFeatured && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-accent text-light-on-surface font-body text-label-sm font-bold uppercase tracking-wide shadow-sm">
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">star</span>
              <span>Destaque</span>
            </span>
          )}
        </div>

        <div className="absolute bottom-3 left-3.5 flex flex-col">
          {launch.priceFrom !== null ? (
            <>
              <span className="font-body text-label-sm text-dark-on-surface/85 uppercase tracking-wider">A partir de</span>
              <span className="font-headline text-headline-md font-bold text-dark-on-surface tabular-nums">
                {formatPrice(launch.priceFrom)}
              </span>
            </>
          ) : (
            <span className="font-body text-label-md text-dark-on-surface/85 uppercase tracking-wider">Preço sob consulta</span>
          )}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-4">
        <div className="flex flex-col gap-3">
          <div>
            <h2 className="font-headline text-title-lg font-bold text-light-on-surface">{launch.name}</h2>
            <p className="flex items-center gap-1 font-body text-body-sm text-light-on-surface-variant mt-0.5">
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">location_on</span>
              <span>{formatLocation(launch)}</span>
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <SpecBox label="Metragem" value={formatRange(launch.areaMin, launch.areaMax, '-', ' m²')} />
            <SpecBox label="Dormitórios" value={formatRange(launch.bedroomsMin, launch.bedroomsMax, ' a ')} />
            <SpecBox label="Vagas" value={formatRange(launch.parkingMin, launch.parkingMax, ' a ')} />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-body text-label-md font-semibold text-light-on-surface">Espelho de Vendas</span>
              <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                {units.sold}/{units.total} vendidas ({percent}%)
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`Unidades vendidas de ${launch.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="w-full h-2 rounded-full bg-light-surface-variant overflow-hidden"
            >
              <div className="h-full rounded-full bg-light-primary" style={{ width: `${percent}%` }} />
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5 font-mono text-label-sm tabular-nums">
              <span className={`inline-flex items-center gap-1 ${UNIT_TEXT_CLASS.disponivel}`}>
                <span className={`w-2 h-2 rounded-full ${UNIT_DOT_CLASS.disponivel}`} aria-hidden="true" />
                <span>{units.available} Disp.</span>
              </span>
              <span className={`inline-flex items-center gap-1 ${UNIT_TEXT_CLASS.reservada}`}>
                <span className={`w-2 h-2 rounded-full ${UNIT_DOT_CLASS.reservada}`} aria-hidden="true" />
                <span>{units.reserved} Reserv.</span>
              </span>
              <span className={`inline-flex items-center gap-1 ${UNIT_TEXT_CLASS.vendida}`}>
                <span className={`w-2 h-2 rounded-full ${UNIT_DOT_CLASS.vendida}`} aria-hidden="true" />
                <span>{units.sold} Vendidas</span>
              </span>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-light-outline-variant/40 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenUnits(launch)}
            className="inline-flex items-center gap-1 font-body text-label-md font-semibold text-light-primary hover:underline"
          >
            <span>Ver unidades &amp; espelho</span>
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">chevron_right</span>
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={`Editar ${launch.name}`}
              disabled={isBusy}
              onClick={() => onEdit(launch)}
              className={iconButtonClass}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">edit_square</span>
            </button>
            <button
              type="button"
              aria-label={`Excluir ${launch.name}`}
              disabled={isBusy}
              onClick={() => onDelete(launch)}
              className={dangerIconButtonClass}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">delete</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}

export default LaunchCard
