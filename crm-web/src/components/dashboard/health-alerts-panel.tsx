import type { Broker } from '../../types/pipeline'
import { formatInteger, formatRate } from './dashboard-format'
import { COOLING_HOURS, formatIdleDuration, HEALTHY_CONVERSION, type HealthAlerts } from './manager-metrics'
import ManagerSection from './manager-section'

const MAX_HIGHLIGHTS = 5

interface AlertCardProps {
  title: string
  icon: string
  headline: string
  description: string
  highlights: string[]
  articleClassName: string
  titleClassName: string
  iconClassName: string
  dividerClassName: string
}

function AlertCard({
  title,
  icon,
  headline,
  description,
  highlights,
  articleClassName,
  titleClassName,
  iconClassName,
  dividerClassName,
}: AlertCardProps) {
  return (
    <article className={`h-full p-4 rounded-md flex flex-col gap-3 ${articleClassName}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className={`font-body text-title-md ${titleClassName}`}>{title}</h3>
        <span className={`material-symbols-outlined text-title-md ${iconClassName}`} aria-hidden="true">
          {icon}
        </span>
      </div>
      <p className="font-body text-body-sm font-semibold text-light-on-surface text-balance">{headline}</p>
      <p className="font-body text-body-sm text-light-on-surface-variant">{description}</p>
      {highlights.length > 0 && (
        <div className={`pt-2 border-t flex flex-col gap-1.5 font-body text-body-sm ${dividerClassName}`}>
          <span className="font-semibold text-light-on-surface">Casos em Destaque:</span>
          <ul className="flex flex-col gap-1 text-light-on-surface-variant">
            {highlights.map((highlight) => (
              <li key={highlight}>• {highlight}</li>
            ))}
          </ul>
        </div>
      )}
    </article>
  )
}

function HealthAlertsPanel({ alerts, brokers }: { alerts: HealthAlerts; brokers: Broker[] }) {
  const brokerNames = new Map(brokers.map((broker) => [broker.id, broker.name]))
  const brokerName = (brokerId: string | null) =>
    brokerId ? (brokerNames.get(brokerId) ?? brokerId) : 'Sem corretor'

  return (
    <ManagerSection
      title="6. Alertas de Saúde da Operação"
      subtitle="Monitoramento preventivo para ação imediata da gerência sobre gargalos operacionais"
      headerClassName="flex flex-col gap-0.5"
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <AlertCard
          title="Conversão em Risco"
          icon="trending_down"
          headline={`${formatInteger(alerts.conversionRisk.length)} corretor(es) com conversão abaixo do patamar saudável (< ${HEALTHY_CONVERSION}%)`}
          description={`Corretores que estão realizando visitas no período mas convertem menos de ${HEALTHY_CONVERSION}% em fechamento. Recomendado acompanhamento de postura e alinhamento de tabela.`}
          highlights={alerts.conversionRisk
            .slice(0, MAX_HIGHLIGHTS)
            .map(
              (row) =>
                `${row.broker.name}: ${formatInteger(row.totals.visits)} visitas, ${formatInteger(row.totals.sales)} vendas (${formatRate(row.visitConversion ?? 0)})`,
            )}
          articleClassName="bg-light-error-container/20 border border-light-error/30"
          titleClassName="text-light-error"
          iconClassName="text-light-error"
          dividerClassName="border-light-error/20"
        />
        <AlertCard
          title="Risco de Esfriamento"
          icon="ac_unit"
          headline={`${formatInteger(alerts.cooling.length)} lead(s) QUENTES sem contato há mais de ${COOLING_HOURS}h`}
          description={`Leads com temperatura Quente que não recebem follow-up há ${COOLING_HOURS} horas ou mais. Alto risco de esfriamento do cliente.`}
          highlights={alerts.cooling
            .slice(0, MAX_HIGHLIGHTS)
            .map(
              ({ lead, idleMs }) =>
                `${lead.name} (${lead.phone}) — ${formatIdleDuration(idleMs)} [${brokerName(lead.brokerId)}]`,
            )}
          articleClassName="bg-warning-container/35 border border-warning/30"
          titleClassName="text-on-warning-container"
          iconClassName="text-on-warning-container"
          dividerClassName="border-warning/20"
        />
        <AlertCard
          title="No-Show / Reagendar"
          icon="event_repeat"
          headline={`${formatInteger(alerts.noShows.length)} agendamento(s) que não viraram visita realizada`}
          description="Leads com visitas agendadas no período que não registraram visita concluída ou marcaram Não Compareceu. Oportunidade de reagendamento."
          highlights={alerts.noShows
            .slice(0, MAX_HIGHLIGHTS)
            .map(({ lead, reason }) => `${lead.name} (${reason}) — ${brokerName(lead.brokerId)}`)}
          articleClassName="bg-light-surface-container-low/80 border border-light-outline-variant/40"
          titleClassName="text-light-on-surface"
          iconClassName="text-light-primary"
          dividerClassName="border-light-outline-variant/30"
        />
      </div>
    </ManagerSection>
  )
}

export default HealthAlertsPanel
