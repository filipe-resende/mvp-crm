import { useState } from 'react'
import type {
  Broker,
  IncomeRange,
  Origin,
  SourcePage,
  Typology,
} from '@/types/pipeline'
import {
  ALL,
  AWARENESS_LEVELS,
  DEFAULT_DATE_RANGE,
  NO_SOURCE_PAGE,
  TEMPERATURES,
  UNASSIGNED,
  toggleItem,
  type PipelineFilters,
} from './pipeline-filters'
import type { DateRange } from '@/types/date-range'
import { addDays, todayIsoDate } from '@/utils/agenda'
import { temperatureConfig } from './pipeline-styles'

interface FilterPanelProps {
  filters: PipelineFilters
  brokers: Broker[]
  origins: Origin[]
  sourcePages: SourcePage[]
  incomeRanges: IncomeRange[]
  typologies: Typology[]
  onChange: (filters: PipelineFilters) => void
  /** Visão do corretor: sem o seletor de corretor e com atalhos de "Data de cadastro". */
  isBrokerView?: boolean
}

/** Atalhos de período da visão do corretor (dias contando hoje). */
const QUICK_PERIODS = [
  { label: 'Hoje', days: 1 },
  { label: 'Últimos 7 dias', days: 7 },
  { label: 'Últimos 30 dias', days: 30 },
]

const selectClass =
  'w-full rounded-md border-light-outline-variant/60 bg-light-surface-container-lowest/85 text-body-sm font-body text-light-on-surface focus:border-light-primary focus:ring-light-primary'
const dateInputClass =
  'px-2.5 py-1 rounded-md bg-light-surface-container-lowest/90 border border-light-outline-variant/60 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary'

function FilterPanel({
  filters,
  brokers,
  origins,
  sourcePages,
  incomeRanges,
  typologies,
  onChange,
  isBrokerView = false,
}: FilterPanelProps) {
  const [draftPeriod, setDraftPeriod] = useState<DateRange>(
    filters.period ?? DEFAULT_DATE_RANGE,
  )

  function update<K extends keyof PipelineFilters>(
    key: K,
    value: PipelineFilters[K],
  ) {
    onChange({ ...filters, [key]: value })
  }

  return (
    <section
      aria-label="Filtros avançados do pipeline"
      className="p-4 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-col gap-3"
    >
      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${isBrokerView ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
        {!isBrokerView && (
          <label className="flex flex-col gap-1">
            <span className="font-body text-label-md text-light-on-surface-variant">
              Corretor
            </span>
            <select
              className={selectClass}
              value={filters.brokerId}
              onChange={(event) => update('brokerId', event.target.value)}
            >
              <option value={ALL}>Todos os Corretores</option>
              <option value={UNASSIGNED}>Sem Atribuição</option>
              {brokers.map((broker) => (
                <option key={broker.id} value={broker.id}>
                  {broker.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="flex flex-col gap-1">
          <span className="font-body text-label-md text-light-on-surface-variant">
            Origem
          </span>
          <select
            className={selectClass}
            value={filters.originId}
            onChange={(event) => update('originId', event.target.value)}
          >
            <option value={ALL}>Origem (Todas)</option>
            {origins.map((origin) => (
              <option key={origin.id} value={origin.id}>
                {origin.name} ({origin.leadCount})
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-body text-label-md text-light-on-surface-variant">
            Página de Origem
          </span>
          <select
            className={selectClass}
            value={filters.sourcePageId}
            onChange={(event) => update('sourcePageId', event.target.value)}
          >
            <option value={ALL}>Todas as páginas</option>
            <option value={NO_SOURCE_PAGE}>Sem página definida</option>
            {sourcePages.map((page) => (
              <option key={page.id} value={page.id}>
                {page.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-body text-label-md text-light-on-surface-variant">
            Renda Mensal
          </span>
          <select
            className={selectClass}
            value={filters.incomeRangeId}
            onChange={(event) => update('incomeRangeId', event.target.value)}
          >
            <option value={ALL}>Renda Mensal (Todas)</option>
            {incomeRanges.map((range) => (
              <option key={range.id} value={range.id}>
                {range.label} ({range.leadCount})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline-variant/30">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="font-body text-label-md text-light-on-surface-variant mr-0.5">
              Temperatura:
            </span>
            {TEMPERATURES.map((temperature) => {
              const config = temperatureConfig[temperature]
              const isActive = filters.temperatures.includes(temperature)

              return (
                <button
                  key={temperature}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() =>
                    update(
                      'temperatures',
                      toggleItem(filters.temperatures, temperature),
                    )
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-body text-label-md hover:opacity-90 transition-opacity ${config.chip}${isActive ? ` ring-2 ${config.chipRing}` : ''}`}
                >
                  <span
                    className={`material-symbols-outlined text-body-md ${config.chipIcon}${config.chipIconFilled ? ' icon-filled' : ''}`}
                    aria-hidden="true"
                  >
                    {config.icon}
                  </span>
                  <span>{config.label}</span>
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-1">
            <span className="font-body text-label-md text-light-on-surface-variant mr-1">
              Consciência:
            </span>
            {AWARENESS_LEVELS.map((level) => {
              const isActive = filters.awareness.includes(level)

              return (
                <button
                  key={level}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() =>
                    update('awareness', toggleItem(filters.awareness, level))
                  }
                  className={`px-2 py-1 rounded-full font-mono text-mono-sm transition-colors duration-150 ease-out ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container text-light-on-surface-variant hover:bg-light-surface-variant'
                  }`}
                >
                  {level}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-1">
            <span className="font-body text-label-md text-light-on-surface-variant mr-1">
              Tipologia:
            </span>
            <select
              aria-label="Tipologia"
              value={filters.typologyId}
              onChange={(event) => update('typologyId', event.target.value)}
              className="rounded-full border-light-outline-variant/60 bg-light-surface-container-lowest/85 py-1 pl-3 pr-7 text-label-md font-body text-light-on-surface focus:border-light-primary focus:ring-light-primary"
            >
              <option value={ALL}>Todas</option>
              {typologies.map((typology) => (
                <option key={typology.id} value={typology.id}>
                  {typology.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            update('period', { ...draftPeriod })
          }}
        >
          {isBrokerView && (
            <>
              <span className="font-body text-label-md text-light-on-surface-variant mr-0.5">Data de cadastro:</span>
              {QUICK_PERIODS.map((quick) => {
                const today = todayIsoDate()
                const range = { from: addDays(today, 1 - quick.days), to: today }
                const isActive = filters.period?.from === range.from && filters.period.to === range.to
                return (
                  <button
                    key={quick.label}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setDraftPeriod(range)
                      update('period', range)
                    }}
                    className={`px-2.5 py-1 rounded-full font-body text-label-md transition-colors ${
                      isActive
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container text-light-on-surface-variant hover:bg-light-surface-variant'
                    }`}
                  >
                    {quick.label}
                  </button>
                )
              })}
            </>
          )}
          <label
            htmlFor="filtro-data-de"
            className="font-body text-label-sm uppercase tracking-wider text-light-on-surface-variant"
          >
            De
          </label>
          <input
            id="filtro-data-de"
            type="date"
            value={draftPeriod.from}
            max={draftPeriod.to || undefined}
            onChange={(event) =>
              setDraftPeriod({ ...draftPeriod, from: event.target.value })
            }
            className={dateInputClass}
          />
          <label
            htmlFor="filtro-data-para"
            className="font-body text-label-sm uppercase tracking-wider text-light-on-surface-variant ml-1"
          >
            Até
          </label>
          <input
            id="filtro-data-para"
            type="date"
            value={draftPeriod.to}
            min={draftPeriod.from || undefined}
            onChange={(event) =>
              setDraftPeriod({ ...draftPeriod, to: event.target.value })
            }
            className={dateInputClass}
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-md shadow-sm hover:opacity-90 transition-opacity"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              filter_alt
            </span>
            <span>Aplicar</span>
          </button>
          {filters.period && (
            <button
              type="button"
              onClick={() => update('period', null)}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-light-on-surface-variant font-body text-label-md hover:bg-light-surface-container-low transition-colors"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                close
              </span>
              <span>Limpar período</span>
            </button>
          )}
        </form>
      </div>
    </section>
  )
}

export default FilterPanel
