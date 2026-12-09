import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  formatMoney,
  ITBI_BONUS_LABEL,
  parseMoney,
  TABLE_LABEL,
  type MontadorFormValues,
} from '@/utils/proposal'
import { monthLabel, type SimulationResult } from '@/utils/proposal-simulation'

// "Prévia de Impressão (PDF)": documento enviado ao cliente. Renda e avaliação são de uso interno e NÃO aparecem
// (como avisa o modelo). O botão imprime pelo navegador ("Salvar como PDF"); o CSS de impressão em index.css
// esconde o app (#root) e deixa só este portal.

interface PrintPreviewProps {
  values: MontadorFormValues
  sim: SimulationResult
  brokerName: string
  onClose: () => void
}

const percentFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const today = () =>
  new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date())

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 break-inside-avoid">
      <h2 className="font-headline text-title-md text-light-primary border-b border-light-outline-variant/60 pb-1">{title}</h2>
      {children}
    </section>
  )
}

function Row({ label, value, strong = false }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-0.5">
      <span className="text-light-on-surface-variant">{label}</span>
      <span className={`text-right tabular-nums ${strong ? 'font-semibold text-light-on-surface' : 'text-light-on-surface'}`}>{value}</span>
    </div>
  )
}

function PrintPreview({ values, sim, brokerName, onClose }: PrintPreviewProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const listPrice = parseMoney(values.listPrice)
  const discount = parseMoney(values.discount)
  const salePrice = listPrice - discount
  const isCaixa = values.table === 'caixa'
  const actValue = parseMoney(values.actValue)
  const signals = values.signals.filter((signal) => parseMoney(signal.value) > 0)
  const count = Number.parseInt(values.installmentCount, 10) || 0
  const system = values.amortization === 'price' ? 'Tabela Price (parcelas fixas)' : 'Tabela SAC (parcelas decrescentes)'
  const unit = [values.unit, values.typology].filter((part) => part.trim()).join(' · ')

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Prévia de impressão da proposta"
      className="print-portal fixed inset-0 z-[60] bg-light-on-background/55 backdrop-blur-sm overflow-y-auto p-4 print:p-0"
    >
      <div className="print:hidden max-w-[210mm] mx-auto mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="font-body text-label-md text-light-on-primary">Prévia do documento enviado ao cliente</span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-surface-container-lowest text-light-on-surface font-body text-label-md font-medium"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md font-semibold shadow-sm"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">print</span>
            Imprimir / Salvar PDF
          </button>
        </div>
      </div>

      <article className="max-w-[210mm] mx-auto bg-white text-light-on-surface font-body text-body-sm shadow-2xl rounded-md print:shadow-none print:rounded-none p-10 print:p-0 flex flex-col gap-6">
        <header className="flex items-start justify-between gap-4 pb-4 border-b-2 border-light-primary">
          <div className="flex flex-col gap-1">
            <span className="font-body text-label-sm uppercase tracking-wide text-light-on-surface-variant">Proposta Comercial</span>
            <h1 className="font-headline text-headline-md text-light-on-surface">{values.developmentName || 'Empreendimento'}</h1>
            <span className="text-light-on-surface-variant">{unit || 'Unidade a definir'}</span>
          </div>
          <div className="text-right flex flex-col gap-0.5">
            <span className="text-light-on-surface-variant">{today()}</span>
            <span>Corretor: <strong>{brokerName || '—'}</strong></span>
            <span className="text-light-on-surface-variant">Tabela: {TABLE_LABEL[values.table]}</span>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-6">
          <Block title="Cliente">
            <Row label="Nome" value={values.clientName || '—'} />
            <Row label="Telefone" value={values.clientPhone || '—'} />
          </Block>
          <Block title="Imóvel">
            <Row label="Unidade" value={values.unit || '—'} />
            <Row label="Tipologia" value={values.typology || '—'} />
            <Row label="Vagas" value={values.parkingSpaces || '—'} />
          </Block>
        </div>

        <Block title="Valores">
          <Row label="Valor de tabela" value={formatMoney(listPrice)} />
          {discount > 0 && <Row label="Desconto concedido" value={`− ${formatMoney(discount)}`} />}
          <Row label="Valor final de venda" value={formatMoney(salePrice)} strong />
          {isCaixa && values.itbiBonus && (
            <span className="self-start mt-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-semibold">
              ★ {ITBI_BONUS_LABEL}
            </span>
          )}
        </Block>

        <Block title={`Condição de Pagamento — ${TABLE_LABEL[values.table]}`}>
          <Row label="Entrada total" value={formatMoney(sim.downPayment)} strong />
          {actValue > 0 && <Row label="Ato no contrato" value={formatMoney(actValue)} />}
          {signals.map((signal, index) => (
            <Row
              key={index}
              label={`Sinal ${index + 1}${signal.annual ? ' (anual / intermediária)' : ''} — ${monthLabel(signal.month || null)}`}
              value={formatMoney(parseMoney(signal.value))}
            />
          ))}
          {sim.installment > 0 && (
            <Row
              label={`Saldo da entrada em ${count}x a partir de ${monthLabel(sim.installmentStartMonth)}`}
              value={`${count}x de ${formatMoney(sim.installment)}`}
            />
          )}
          {sim.installment > 0 && (
            <p className="text-light-on-surface-variant">
              {sim.hasCorrection
                ? `Parcelas com correção de ${percentFormatter.format(sim.constructionRate)}% a.m. durante a obra e ${percentFormatter.format(sim.postConstructionRate)}% a.m. após a obra.`
                : 'Parcelas fixas, sem correção.'}
            </p>
          )}
          <Row
            label={isCaixa ? `Financiamento Caixa (${values.program === 'mcmv' ? 'MCMV' : 'SBPE'})` : 'Saldo na entrega das chaves'}
            value={formatMoney(sim.financing)}
            strong
          />
          {isCaixa && (
            <Row label={`Parcela pós-chave estimada — ${system}`} value={`~${formatMoney(sim.postKeyInstallment)}`} />
          )}
          {values.deliveryForecast && <Row label="Previsão de entrega" value={monthLabel(values.deliveryForecast)} />}
        </Block>

        {values.scenarios.length > 0 && (
          <Block title="Comparativo de Cenários">
            <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${values.scenarios.length}, minmax(0, 1fr))` }}>
              {values.scenarios.map((scenario, index) => (
                <div key={scenario.key} className={`p-3 rounded-md border ${index === 0 ? 'border-light-primary' : 'border-light-outline-variant/70'} flex flex-col gap-1`}>
                  <span className="font-headline text-label-lg">{scenario.title || `Cenário #${index + 1}`}</span>
                  {scenario.highlight && <span className="text-light-primary font-medium">{scenario.highlight}</span>}
                  <Row label="Entrada" value={scenario.downPayment ? `R$ ${scenario.downPayment}` : '—'} />
                  <Row label="Financiamento" value={scenario.financing ? `R$ ${scenario.financing}` : '—'} />
                  {scenario.downPaymentDetail && <span className="text-light-on-surface-variant">{scenario.downPaymentDetail}</span>}
                  <Row
                    label={`Pós-obra (${scenario.system === 'price' ? 'Price' : 'SAC'})`}
                    value={scenario.postKeyInstallment ? `R$ ${scenario.postKeyInstallment}` : '—'}
                  />
                  {scenario.note && <span className="italic text-light-on-surface-variant">{scenario.note}</span>}
                </div>
              ))}
            </div>
          </Block>
        )}

        {values.images.length > 0 && (
          <Block title="Imagens">
            <div className="grid grid-cols-2 gap-3">
              {values.images.map((image) => (
                <figure key={image.key} className="break-inside-avoid flex flex-col gap-1">
                  <img src={image.dataUrl} alt={image.fileName} className="w-full max-h-[90mm] object-contain rounded-sm border border-light-outline-variant/50" />
                  <figcaption className="text-label-sm text-light-on-surface-variant">{image.fileName}</figcaption>
                </figure>
              ))}
            </div>
          </Block>
        )}

        {values.notes.trim() && (
          <Block title="Observações">
            <p className="whitespace-pre-line">{values.notes}</p>
          </Block>
        )}

        <footer className="pt-3 border-t border-light-outline-variant/60 text-label-sm text-light-on-surface-variant">
          Valores estimados com base nas condições vigentes na data da proposta; financiamento sujeito à análise e
          aprovação de crédito.
        </footer>
      </article>
    </div>,
    document.body,
  )
}

export default PrintPreview
