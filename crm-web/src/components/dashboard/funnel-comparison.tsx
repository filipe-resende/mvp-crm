import type { Broker } from '../../types/pipeline'
import { formatInteger } from './dashboard-format'
import type { ComparisonStage, ComparisonStageId } from './manager-metrics'
import ManagerSection from './manager-section'

const stagePills: Record<ComparisonStageId, string> = {
  recebido: 'bg-light-error-container text-light-on-error-container',
  conversa: 'bg-warning-container text-on-warning-container',
  agendada: 'bg-success-container text-on-success-container',
  realizada: 'bg-light-surface-variant text-light-primary',
  negociacao: 'bg-warning-container text-on-warning-container',
  fechamento: 'bg-success-container text-on-success-container',
}

interface SeriesStyle {
  text: string
  bar: string
}

const TEAM_STYLE: SeriesStyle = { text: 'text-light-on-surface', bar: 'bg-light-primary' }
const BROKER_A_STYLE: SeriesStyle = { text: 'text-light-secondary', bar: 'bg-light-secondary' }
const BROKER_B_STYLE: SeriesStyle = {
  text: 'text-light-primary-container',
  bar: 'bg-light-primary-container',
}

interface BarRowProps {
  label: string
  value: number
  base: number
  style: SeriesStyle
  labelClassName: string
  emphasize: boolean
}

function BarRow({ label, value, base, style, labelClassName, emphasize }: BarRowProps) {
  const width = base > 0 ? Math.min(100, (value / base) * 100) : 0
  return (
    <div className="grid grid-cols-12 items-center gap-3">
      <span className={`col-span-2 font-body text-body-sm truncate ${labelClassName}`} title={label}>
        {label}
      </span>
      <div className="col-span-9 h-2.5 rounded-full bg-light-surface-container overflow-hidden">
        <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${width}%` }} />
      </div>
      <span
        className={`col-span-1 text-right font-mono text-mono-sm tabular-nums ${style.text} ${emphasize ? 'font-semibold' : ''}`}
      >
        {formatInteger(value)}
      </span>
    </div>
  )
}

interface BrokerSelectProps {
  id: string
  label: string
  labelClassName: string
  value: string
  brokers: Broker[]
  onChange: (brokerId: string) => void
}

function BrokerSelect({ id, label, labelClassName, value, brokers, onChange }: BrokerSelectProps) {
  return (
    <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-light-surface-container-lowest border border-light-outline-variant/50">
      <label htmlFor={id} className={`font-body text-label-sm font-semibold shrink-0 ${labelClassName}`}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-60 py-0.5 pl-1 pr-7 bg-transparent border-0 font-body text-label-md text-light-on-surface focus:ring-0"
      >
        {brokers.map((broker) => (
          <option key={broker.id} value={broker.id}>
            {broker.name}
          </option>
        ))}
      </select>
    </div>
  )
}

interface FunnelComparisonProps {
  stages: ComparisonStage[]
  brokers: Broker[]
  brokerA: Broker | undefined
  brokerB: Broker | undefined
  onBrokerAChange: (brokerId: string) => void
  onBrokerBChange: (brokerId: string) => void
}

function FunnelComparison({
  stages,
  brokers,
  brokerA,
  brokerB,
  onBrokerAChange,
  onBrokerBChange,
}: FunnelComparisonProps) {
  const labelA = brokerA?.shortName ?? 'Corretor A'
  const labelB = brokerB?.shortName ?? 'Corretor B'

  return (
    <ManagerSection
      title="3. Funil Comparativo (Gargalos & Queda de Etapa)"
      subtitle="Compare o funil geral da equipe e sobreponha 2 corretores para identificar onde cada um perde leads"
      icon="bar_chart"
      headerClassName="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      aside={
        <div className="flex flex-col gap-2 shrink-0">
          <BrokerSelect
            id="corretor-a"
            label="Corretor A:"
            labelClassName="text-light-secondary"
            value={brokerA?.id ?? ''}
            brokers={brokers}
            onChange={onBrokerAChange}
          />
          <BrokerSelect
            id="corretor-b"
            label="Corretor B:"
            labelClassName="text-light-primary-container"
            value={brokerB?.id ?? ''}
            brokers={brokers}
            onChange={onBrokerBChange}
          />
        </div>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-light-outline-variant/25">
        <div className="flex flex-wrap items-center gap-4 font-body text-label-md">
          <span className="inline-flex items-center gap-1.5 font-semibold text-light-on-surface">
            <span className="w-3 h-3 rounded-xs bg-light-primary shrink-0" />
            Equipe Inteira (Total)
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-light-secondary">
            <span className="w-3 h-3 rounded-xs bg-light-secondary shrink-0" />
            {brokerA?.name ?? 'Corretor A'}
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-light-primary-container">
            <span className="w-3 h-3 rounded-xs bg-light-primary-container shrink-0" />
            {brokerB?.name ?? 'Corretor B'}
          </span>
        </div>
        <span className="font-body text-body-sm text-light-on-surface-variant">
          As {stages.length} etapas válidas oficiais do JPAIVA CRM
        </span>
      </div>

      <div className="flex flex-col gap-4">
        {stages.map((stage, index) => {
          const isLast = index === stages.length - 1
          return (
            <div key={stage.definition.id} className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`font-body text-title-md ${isLast ? 'text-light-primary' : 'text-light-on-surface'}`}
                  >
                    {stage.definition.label}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-body text-label-sm ${stagePills[stage.definition.id]}`}
                  >
                    Etapa {index + 1}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-mono-sm tabular-nums">
                  <span className="text-light-on-surface">
                    Total: <strong>{formatInteger(stage.team)}</strong>
                  </span>
                  <span className={`text-light-secondary ${stage.brokerA > 0 ? 'font-semibold' : ''}`}>
                    {labelA}: {formatInteger(stage.brokerA)}
                  </span>
                  <span
                    className={`text-light-primary-container ${stage.brokerB > 0 ? 'font-semibold' : ''}`}
                  >
                    {labelB}: {formatInteger(stage.brokerB)}
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-md bg-light-surface-container-low/75 border border-light-outline-variant/30 flex flex-col gap-2">
                <BarRow
                  label="Equipe"
                  value={stage.team}
                  base={stage.team}
                  style={TEAM_STYLE}
                  labelClassName="text-light-on-surface-variant"
                  emphasize={false}
                />
                <BarRow
                  label={labelA}
                  value={stage.brokerA}
                  base={stage.team}
                  style={BROKER_A_STYLE}
                  labelClassName={BROKER_A_STYLE.text}
                  emphasize={stage.brokerA > 0}
                />
                <BarRow
                  label={labelB}
                  value={stage.brokerB}
                  base={stage.team}
                  style={BROKER_B_STYLE}
                  labelClassName={BROKER_B_STYLE.text}
                  emphasize={stage.brokerB > 0}
                />
              </div>
            </div>
          )
        })}
      </div>
    </ManagerSection>
  )
}

export default FunnelComparison
