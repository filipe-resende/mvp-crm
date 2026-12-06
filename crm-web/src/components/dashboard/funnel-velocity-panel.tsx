import type { Broker, Stage, Temperature } from '../../types/pipeline'
import { formatDecimal, formatInteger } from './dashboard-format'
import { idleDays, stageLabel, STALLED_DAYS, type FunnelVelocity, type IdleLead } from './manager-metrics'
import ManagerSection from './manager-section'

const MAX_STALLED_ROWS = 10

const temperaturePills: Record<Temperature, { label: string; className: string }> = {
  quente: { label: 'Quente', className: 'bg-light-error-container text-light-on-error-container' },
  morno: { label: 'Morno', className: 'bg-warning-container text-on-warning-container' },
  frio: { label: 'Frio', className: 'bg-light-surface-variant text-light-primary' },
}

interface VelocityCard {
  title: string
  value: number | null
  caption: string
  valueClass: string
}

interface FunnelVelocityPanelProps {
  velocity: FunnelVelocity
  stalled: IdleLead[]
  stages: Stage[]
  brokers: Broker[]
}

function FunnelVelocityPanel({ velocity, stalled, stages, brokers }: FunnelVelocityPanelProps) {
  const brokerNames = new Map(brokers.map((broker) => [broker.id, broker.name]))
  const visibleRows = stalled.slice(0, MAX_STALLED_ROWS)

  const cards: VelocityCard[] = [
    {
      title: 'Agendamento ➔ Visita Realizada',
      value: velocity.scheduleToVisit,
      caption: 'Média de tempo até o cliente pisar no stand',
      valueClass: 'text-light-on-surface',
    },
    {
      title: 'Visita Realizada ➔ Proposta/Negociação',
      value: velocity.visitToNegotiation,
      caption: 'Tempo para montagem de pasta e fluxo de pagamento',
      valueClass: 'text-light-on-surface',
    },
    {
      title: 'Negociação ➔ Fechamento/Venda',
      value: velocity.negotiationToClose,
      caption: 'Aprovação de crédito, contrato e assinatura',
      valueClass: 'text-light-primary',
    },
  ]

  return (
    <ManagerSection
      title="5. Velocidade do Funil (Lead Time & Gargalos)"
      subtitle={`Tempo médio de passagem entre etapas e lista de leads estagnados há mais de ${STALLED_DAYS} dias`}
      headerClassName="flex flex-col gap-0.5"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {cards.map((card) => (
          <div
            key={card.title}
            className="p-4 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/35 flex flex-col gap-1"
          >
            <span className="font-body text-label-sm uppercase tracking-wider text-light-on-surface-variant">
              {card.title}
            </span>
            <span className={`font-headline text-headline-lg tabular-nums ${card.valueClass}`}>
              {card.value === null ? '—' : `${formatDecimal(card.value)} dias`}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">{card.caption}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <h3 className="font-body text-title-md text-light-on-surface">
          Leads Estagnados no Funil (Gargalo &gt; {STALLED_DAYS} dias)
        </h3>
        <span className="px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-mono text-mono-sm font-semibold tabular-nums">
          {formatInteger(stalled.length)} leads identificados
        </span>
      </div>

      {visibleRows.length === 0 ? (
        <p className="py-4 text-center font-body text-body-sm text-light-on-surface-variant">
          Nenhum lead estagnado. Ótimo trabalho da equipe!
        </p>
      ) : (
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant/40 text-light-on-surface-variant">
                <th scope="col" className="py-2 px-2 font-body text-label-sm uppercase tracking-wider">Lead</th>
                <th scope="col" className="py-2 px-2 font-body text-label-sm uppercase tracking-wider">Etapa Atual</th>
                <th scope="col" className="py-2 px-2 font-body text-label-sm uppercase tracking-wider">Temperatura</th>
                <th scope="col" className="py-2 px-2 font-body text-label-sm uppercase tracking-wider text-right">
                  Dias Sem Contato
                </th>
                <th scope="col" className="py-2 px-2 font-body text-label-sm uppercase tracking-wider">
                  Corretor Responsável
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/25 font-body text-body-sm">
              {visibleRows.map(({ lead, idleMs }) => {
                const pill = temperaturePills[lead.temperature]
                return (
                  <tr key={lead.id}>
                    <td className="py-2 px-2 font-medium">
                      {lead.name}{' '}
                      <span className="text-light-on-surface-variant font-mono text-mono-sm">{lead.phone}</span>
                    </td>
                    <td className="py-2 px-2 font-mono text-mono-sm">{stageLabel(stages, lead.stageId)}</td>
                    <td className="py-2 px-2">
                      <span className={`px-2 py-0.5 rounded-full text-label-sm ${pill.className}`}>{pill.label}</span>
                    </td>
                    <td className="py-2 px-2 text-right font-mono text-mono-sm font-semibold text-light-error tabular-nums">
                      {formatInteger(idleDays(idleMs))} dias
                    </td>
                    <td className="py-2 px-2">
                      {lead.brokerId ? (brokerNames.get(lead.brokerId) ?? lead.brokerId) : 'Sem corretor'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {stalled.length > visibleRows.length && (
            <p className="pt-2 font-body text-body-sm text-light-on-surface-variant">
              Exibindo os {visibleRows.length} leads há mais tempo sem contato.
            </p>
          )}
        </div>
      )}
    </ManagerSection>
  )
}

export default FunnelVelocityPanel
