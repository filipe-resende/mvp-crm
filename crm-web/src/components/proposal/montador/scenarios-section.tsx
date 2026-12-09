import type { AmortizationSystem } from '@/types/proposal'
import { montadorErrorClass } from '@/components/proposal/proposal-styles'
import { maskMoney, type ScenarioForm } from '@/utils/proposal'

// Seção 3 do modelo: "Comparativo de Cenários (Até 3 por Proposta)".

const MAX_SCENARIOS = 3
const fieldClass =
  'w-full px-2.5 py-1.5 rounded-sm border-light-outline-variant/60 bg-light-surface-container-lowest text-body-sm text-light-on-surface focus:border-light-primary focus:ring-light-primary'
const labelClass = 'font-body text-label-sm text-light-on-surface-variant'

interface ScenariosSectionProps {
  scenarios: ScenarioForm[]
  error?: string
  onChange: (scenarios: ScenarioForm[]) => void
  /** Cenário preenchido com a simulação atual (seção 2). */
  fromSimulation: () => ScenarioForm
}

function ScenariosSection({ scenarios, error, onChange, fromSimulation }: ScenariosSectionProps) {
  function update(key: string, patch: Partial<ScenarioForm>) {
    onChange(scenarios.map((scenario) => (scenario.key === key ? { ...scenario, ...patch } : scenario)))
  }

  function refresh(scenario: ScenarioForm) {
    const simulated = fromSimulation()
    update(scenario.key, {
      downPayment: simulated.downPayment,
      financing: simulated.financing,
      downPaymentDetail: simulated.downPaymentDetail,
      postKeyInstallment: simulated.postKeyInstallment,
      system: simulated.system,
      title: scenario.title.trim() ? scenario.title : simulated.title,
    })
  }

  return (
    <section aria-labelledby="sec3-title" className="p-5 rounded-xl bg-light-surface-container-lowest/85 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-light-outline-variant/40">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-md bg-light-primary text-light-on-primary font-headline text-label-md font-bold inline-flex items-center justify-center">3</span>
          <h2 id="sec3-title" className="font-headline text-title-lg text-light-on-surface">Comparativo de Cenários (Até 3 por Proposta)</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm font-semibold">
            {scenarios.length} {scenarios.length === 1 ? 'Cenário Ativo' : 'Cenários Ativos'}
          </span>
          {scenarios.length < MAX_SCENARIOS && (
            <button
              type="button"
              onClick={() => onChange([...scenarios, fromSimulation()])}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md font-semibold transition-colors"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">add</span>
              <span>Adicionar Cenário</span>
            </button>
          )}
        </div>
      </div>

      {scenarios.length === 0 ? (
        <p className="p-4 rounded-lg border-2 border-dashed border-light-outline-variant/60 font-body text-body-sm text-light-on-surface-variant text-center">
          Nenhum cenário ainda. "Adicionar Cenário" cria um cenário com os valores da simulação acima, que você pode
          ajustar livremente.
        </p>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {scenarios.map((scenario, index) => {
            const isMain = index === 0
            const money = (field: 'downPayment' | 'financing' | 'postKeyInstallment', label: string) => (
              <label className="flex flex-col gap-1">
                <span className={labelClass}>{label}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0,00"
                  value={scenario[field]}
                  onChange={(event) => update(scenario.key, { [field]: maskMoney(event.target.value) })}
                  className={`${fieldClass} font-mono`}
                />
              </label>
            )
            const text = (field: 'title' | 'highlight' | 'downPaymentDetail' | 'note', label: string, maxLength: number) => (
              <label className="flex flex-col gap-1">
                <span className={labelClass}>{label}</span>
                <input
                  type="text"
                  maxLength={maxLength}
                  value={scenario[field]}
                  aria-invalid={field === 'title' && !scenario.title.trim() && Boolean(error)}
                  onChange={(event) => update(scenario.key, { [field]: event.target.value })}
                  className={`${fieldClass} font-body`}
                />
              </label>
            )
            return (
              <div
                key={scenario.key}
                className={`p-4 rounded-lg bg-light-surface-container-low/85 border flex flex-col gap-3 ${
                  isMain ? 'border-light-primary/50' : 'border-light-outline-variant/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-headline text-title-md ${isMain ? 'text-light-primary' : 'text-light-on-surface'}`}>
                    Cenário #{index + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <span
                      className={`px-2 py-0.5 rounded-full font-body text-label-sm ${
                        isMain ? 'bg-light-primary text-light-on-primary font-semibold' : 'bg-light-surface-variant text-light-on-surface-variant'
                      }`}
                    >
                      {isMain ? 'Principal' : 'Alternativa'}
                    </span>
                    <button
                      type="button"
                      title="Atualizar valores com a simulação atual"
                      aria-label={`Atualizar cenário ${index + 1} com a simulação atual`}
                      onClick={() => refresh(scenario)}
                      className="p-1 rounded-md text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-variant/60"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">sync</span>
                    </button>
                    <button
                      type="button"
                      title="Remover cenário"
                      aria-label={`Remover cenário ${index + 1}`}
                      onClick={() => onChange(scenarios.filter((item) => item.key !== scenario.key))}
                      className="p-1 rounded-md text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/60"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">delete</span>
                    </button>
                  </div>
                </div>
                {text('title', 'Título do Cenário', 120)}
                {text('highlight', 'Destaque / Apelo', 200)}
                <div className="grid grid-cols-2 gap-2">
                  {money('downPayment', 'Valor Entrada (R$)')}
                  {money('financing', 'Financiamento (R$)')}
                </div>
                {text('downPaymentDetail', 'Detalhe da Entrada', 200)}
                <div className="grid grid-cols-2 gap-2">
                  {money('postKeyInstallment', 'Parcela Pós-Obra (R$)')}
                  <label className="flex flex-col gap-1">
                    <span className={labelClass}>Sistema: Price / SAC</span>
                    <select
                      value={scenario.system}
                      onChange={(event) => update(scenario.key, { system: event.target.value as AmortizationSystem })}
                      className={`${fieldClass} font-body`}
                    >
                      <option value="price">Price</option>
                      <option value="sac">SAC</option>
                    </select>
                  </label>
                </div>
                {text('note', 'Observação', 200)}
              </div>
            )
          })}
        </div>
      )}
      {error && <span className={montadorErrorClass}>{error}</span>}
    </section>
  )
}

export default ScenariosSection
