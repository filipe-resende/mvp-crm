import type { Awareness, Temperature } from '../../types/pipeline'
import { formatInteger, formatPercent, formatRate } from './dashboard-format'
import type { LeadQuality } from './manager-metrics'
import ManagerSection from './manager-section'

const temperatureStyles: Record<Temperature, { label: string; text: string; bar: string }> = {
  quente: { label: 'Quente', text: 'text-light-error', bar: 'bg-light-error' },
  morno: { label: 'Morno', text: 'text-on-warning-container', bar: 'bg-accent' },
  frio: { label: 'Frio', text: 'text-light-primary', bar: 'bg-light-primary' },
}

const awarenessStyles: Record<Awareness, { label: string; value: string }> = {
  NC0: { label: 'Inconsciente', value: 'text-light-on-surface' },
  NC1: { label: 'Problema', value: 'text-light-primary' },
  NC2: { label: 'Solução', value: 'text-light-on-surface' },
  NC3: { label: 'Decidido', value: 'text-success' },
}

const card =
  'p-4 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/35 flex flex-col gap-3'

function LeadQualityPanel({ quality }: { quality: LeadQuality }) {
  const bestConversion = quality.origins[0]?.conversion ?? 0

  return (
    <ManagerSection
      title="4. Qualidade dos Leads & Canais de Aquisição"
      subtitle="Distribuição por temperatura (Quente/Morno/Frio), Nível de Consciência (NC 0–3) e taxa de conversão por origem"
      headerClassName="flex flex-col gap-0.5"
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-5 flex flex-col gap-4">
          <div className={card}>
            <div className="flex items-center justify-between">
              <h3 className="font-body text-title-md text-light-on-surface">Distribuição por Temperatura</h3>
              <span className="font-mono text-mono-sm font-semibold text-light-on-surface-variant tabular-nums">
                Total: {formatInteger(quality.total)}
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {quality.temperatures.map((row) => {
                const style = temperatureStyles[row.key]
                return (
                  <div key={row.key} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between text-body-sm">
                      <span>{style.label}</span>
                      <span className={`font-mono text-mono-sm font-semibold tabular-nums ${style.text}`}>
                        {formatInteger(row.count)} ({formatPercent(row.percent)})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-light-surface-container overflow-hidden">
                      <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${row.percent}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className={card}>
            <div className="flex items-center justify-between">
              <h3 className="font-body text-title-md text-light-on-surface">Nível de Consciência (NC)</h3>
              <span className="font-body text-body-sm text-light-on-surface-variant">Maturidade de Compra</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {quality.awareness.map((row) => {
                const style = awarenessStyles[row.key]
                return (
                  <div
                    key={row.key}
                    className="p-2.5 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant/30 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-mono text-mono-sm font-semibold text-light-on-surface">{row.key}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">{style.label}</p>
                    </div>
                    <span className={`font-headline text-title-lg tabular-nums ${style.value}`}>
                      {formatInteger(row.count)}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <div className={`xl:col-span-7 ${card}`}>
          <div className="flex items-center justify-between">
            <h3 className="font-body text-title-md text-light-on-surface">
              Leads por Origem &amp; Taxa de Conversão
            </h3>
            <span className="font-body text-body-sm text-light-on-surface-variant">Qual canal mais converte</span>
          </div>
          {quality.origins.length === 0 ? (
            <p className="py-4 text-center font-body text-body-sm text-light-on-surface-variant">
              Nenhum lead recebido no período selecionado.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-light-outline-variant/25 font-body text-body-sm">
              {quality.origins.map((row) => {
                const conversion = `${formatRate(row.conversion)} conv.`
                return (
                  <div key={row.origin.id} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-medium">
                      {row.origin.name}{' '}
                      <span className="text-light-on-surface-variant font-normal">
                        • {formatInteger(row.leads)} leads
                      </span>
                    </span>
                    <span className="font-mono text-mono-sm tabular-nums text-right">
                      {formatInteger(row.visits)} visitas • {formatInteger(row.sales)} vendas •{' '}
                      {row.conversion > 0 ? (
                        <strong className={row.conversion === bestConversion ? 'text-success' : undefined}>
                          {conversion}
                        </strong>
                      ) : (
                        conversion
                      )}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </ManagerSection>
  )
}

export default LeadQualityPanel
