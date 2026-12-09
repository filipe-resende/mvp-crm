import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import ImportHistory from '@/components/import/import-history'
import SpreadsheetDropzone from '@/components/import/spreadsheet-dropzone'
import {
  fetchLeadImports,
  requestMetaAdsSync,
  submitLeadText,
  uploadLeadSpreadsheet,
  validateSpreadsheet,
} from '@/services/lead-import.service'
import type { LeadImport } from '@/types/lead-import'

type ImportTab = 'planilha' | 'texto'

type Feedback = { kind: 'success' | 'error'; message: string }

const TABS: { id: ImportTab; label: string; icon: string }[] = [
  { id: 'planilha', label: 'Planilha Excel / CSV (.xlsx)', icon: 'table_view' },
  { id: 'texto', label: 'Texto Inteligente (1 ou Múltiplos Leads)', icon: 'chat_paste_go' },
]

const COLUMN_GUIDE: { field: string; aliases: string }[] = [
  {
    field: 'Nome',
    aliases:
      'Nome, Nome Lead, Nome Completo, Nomes, Cliente, Lead, Contato, Comprador, Razão Social, Primeiro Nome, Nome/Cadastro',
  },
  {
    field: 'Telefone',
    aliases:
      'Telefone, Celular, WhatsApp, Whats, Fone, Contato Tel (DDD automático e normalizado para (DDD) 9 9999-9999)',
  },
  { field: 'E-mail', aliases: 'E-mail, Email, Mail, Correio' },
  { field: 'Região / Bairro', aliases: 'Região, Bairro, Localização, Interesse, Cidade, Zona' },
  { field: 'Tipologia', aliases: 'Tipologia, Quartos, Tipo, Dormitórios, Unidade' },
  { field: 'Orçamento', aliases: 'Orçamento, Valor, Renda, Faixa, Preço, Budget' },
  { field: 'Finalidade', aliases: 'Finalidade, Objetivo (Moradia ou Investimento)' },
  { field: 'Observações', aliases: 'Observações, Detalhes, Notas, Mensagem, Empreendimento' },
]

const TEXT_PLACEHOLDER = `Exemplo:
Maria Silva - (31) 9 9888-7766 - Interesse 3 quartos Savassi até R$ 650 mil
João Santos - 31991112233 - Investimento`

const SUBMITTED_MESSAGE =
  'enviada para processamento. Os leads válidos entrarão na coluna "Encaminhar" após a validação anti-duplicidade.'

const glassCard =
  'p-5 rounded-lg bg-light-surface-container-lowest/75 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm'

const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-md bg-light-primary text-light-on-primary font-body shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed'

function FeedbackBanner({ feedback }: { feedback: Feedback }) {
  const isSuccess = feedback.kind === 'success'
  return (
    <div
      role={isSuccess ? 'status' : 'alert'}
      className={`flex items-start gap-2 px-4 py-3 rounded-md font-body text-body-sm ${
        isSuccess
          ? 'bg-success-container/70 text-on-success-container'
          : 'bg-light-error-container text-light-on-error-container'
      }`}
    >
      <span className="material-symbols-outlined text-body-md mt-0.5" aria-hidden="true">
        {isSuccess ? 'check_circle' : 'error'}
      </span>
      <span>{feedback.message}</span>
    </div>
  )
}

function ImportPage() {
  const [searchParams] = useSearchParams()
  // `?aba=texto` abre direto no Texto Inteligente (atalho do Pipeline).
  const [activeTab, setActiveTab] = useState<ImportTab>(() =>
    searchParams.get('aba') === 'texto' ? 'texto' : 'planilha',
  )
  const [file, setFile] = useState<File | null>(null)
  const [text, setText] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [syncFeedback, setSyncFeedback] = useState<Feedback | null>(null)
  const [imports, setImports] = useState<LeadImport[]>([])
  const [isLoadingHistory, setIsLoadingHistory] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)

  useEffect(() => {
    let isCancelled = false

    fetchLeadImports()
      .then((items) => {
        if (!isCancelled) setImports(items)
      })
      .catch(() => {
        if (!isCancelled) {
          setHistoryError(
            'Não foi possível carregar o histórico. Confirme se a API do CRM (crm-app) está em execução.',
          )
        }
      })
      .finally(() => {
        if (!isCancelled) setIsLoadingHistory(false)
      })

    return () => {
      isCancelled = true
    }
  }, [])

  function registerImport(item: LeadImport) {
    setImports((current) => [item, ...current])
    setHistoryError(null)
  }

  function handleTabChange(tab: ImportTab) {
    setActiveTab(tab)
    setFeedback(null)
  }

  function handleFileSelect(selected: File) {
    const error = validateSpreadsheet(selected)
    setFeedback(error ? { kind: 'error', message: error } : null)
    setFile(error ? null : selected)
  }

  async function handleSpreadsheetSubmit() {
    if (!file) return
    setIsSubmitting(true)
    setFeedback(null)
    try {
      registerImport(await uploadLeadSpreadsheet(file))
      setFeedback({ kind: 'success', message: `Planilha "${file.name}" ${SUBMITTED_MESSAGE}` })
      setFile(null)
    } catch {
      setFeedback({ kind: 'error', message: 'Não foi possível enviar a planilha. Tente novamente.' })
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleTextSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const content = text.trim()
    if (!content) {
      setFeedback({ kind: 'error', message: 'Cole ao menos uma mensagem com nome e telefone.' })
      return
    }
    setIsSubmitting(true)
    setFeedback(null)
    try {
      registerImport(await submitLeadText(content))
      setFeedback({ kind: 'success', message: `Mensagem ${SUBMITTED_MESSAGE}` })
      setText('')
    } catch {
      setFeedback({ kind: 'error', message: 'Não foi possível enviar o texto. Tente novamente.' })
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleMetaAdsSync() {
    setIsSyncing(true)
    setSyncFeedback(null)
    try {
      registerImport(await requestMetaAdsSync())
      setSyncFeedback({
        kind: 'success',
        message: 'Sincronização solicitada. Os novos leads do Meta Ads serão importados em instantes.',
      })
    } catch {
      setSyncFeedback({
        kind: 'error',
        message: 'Não foi possível solicitar a sincronização. Tente novamente.',
      })
    } finally {
      setIsSyncing(false)
    }
  }

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Importação de Leads — MVP CRM
          </h1>
          <span className="px-3 py-1 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm">
            Planilhas &amp; Texto Múltiplo
          </span>
        </div>
        <p className="font-body text-body-md text-light-on-surface-variant max-w-3xl text-pretty">
          Importe novos leads via planilha Excel (.xlsx / CSV) ou cole mensagens avulsas/múltiplas
          do WhatsApp. Validação anti-duplicidade no servidor e atribuição automática por papel.
        </p>
      </header>

      <section aria-label="Sincronização Meta Ads" className={`${glassCard} flex flex-col gap-4`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="w-11 h-11 rounded-md bg-success-container text-on-success-container inline-flex items-center justify-center shrink-0">
              <span
                className={`material-symbols-outlined text-title-lg${isSyncing ? ' animate-spin' : ''}`}
                aria-hidden="true"
              >
                sync
              </span>
            </span>
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  Sincronização de Leads do Meta Ads (Planilha Google)
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-sm">
                  <span className="w-2 h-2 rounded-full bg-success" />
                  <span>Ao Vivo</span>
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Conexão com a planilha que recebe os formulários de campanhas do Instagram/Facebook
                Ads.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleMetaAdsSync}
            disabled={isSyncing}
            className={`${primaryButton} px-4 py-2.5 text-label-lg shrink-0`}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              cloud_sync
            </span>
            <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar Planilha Meta Ads'}</span>
          </button>
        </div>
        {syncFeedback && <FeedbackBanner feedback={syncFeedback} />}
      </section>

      <section
        aria-label="Regras de importação"
        className="px-4 py-3 rounded-lg bg-light-surface-container-lowest/70 backdrop-blur-xl border border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
            alt_route
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Destino dos leads criados via upload:
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm">
            Coluna &quot;Encaminhar&quot; (Origem a definir)
          </span>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container/70 text-on-success-container font-body text-label-sm">
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            verified_user
          </span>
          <span>Anti-duplicidade ativa (por corretor)</span>
        </div>
      </section>

      <section aria-label="Importação de Planilha ou Texto" className={`${glassCard} flex flex-col gap-5`}>
        <div
          role="tablist"
          aria-label="Modo de importação"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant/40 self-start"
        >
          {TABS.map((tab) => {
            const isActive = tab.id === activeTab
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                onClick={() => handleTabChange(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-sm font-body text-label-md transition-colors ${
                  isActive
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        {feedback && <FeedbackBanner feedback={feedback} />}

        {activeTab === 'planilha' ? (
          <div id="panel-planilha" role="tabpanel" aria-labelledby="tab-planilha" className="flex flex-col gap-5">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Enviar Planilha de Leads (.xlsx ou .csv)
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Aceita Excel (.xlsx) e CSV com cabeçalhos em português
              </p>
            </div>

            <SpreadsheetDropzone
              file={file}
              disabled={isSubmitting}
              onSelect={handleFileSelect}
              onClear={() => setFile(null)}
            />

            {file && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSpreadsheetSubmit}
                  disabled={isSubmitting}
                  className={`${primaryButton} px-4 py-2 text-label-md`}
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    cloud_upload
                  </span>
                  <span>{isSubmitting ? 'Enviando...' : 'Enviar Planilha e Importar'}</span>
                </button>
              </div>
            )}

            <div className="p-4 rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/35 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                  auto_awesome
                </span>
                <h3 className="font-body text-title-md text-light-on-surface">
                  Colunas identificadas automaticamente (cabeçalhos em português flexíveis):
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-body text-body-sm">
                {COLUMN_GUIDE.map((column) => (
                  <div
                    key={column.field}
                    className="p-3 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant/30"
                  >
                    <p className="font-semibold text-light-on-surface">• {column.field}</p>
                    <p className="text-light-on-surface-variant">{column.aliases}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <form
            id="panel-texto"
            role="tabpanel"
            aria-labelledby="tab-texto"
            onSubmit={handleTextSubmit}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-0.5">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Colar Mensagens do WhatsApp (1 ou Múltiplos Leads)
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Cole o texto bruto com nome, telefone e interesse que o sistema extrai e normaliza
                automaticamente.
              </p>
            </div>
            <textarea
              rows={7}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={TEXT_PLACEHOLDER}
              aria-label="Mensagens do WhatsApp"
              disabled={isSubmitting}
              className="w-full p-3.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className={`${primaryButton} px-4 py-2 text-label-md`}
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  auto_fix_high
                </span>
                <span>{isSubmitting ? 'Enviando...' : 'Processar Texto e Importar'}</span>
              </button>
            </div>
          </form>
        )}
      </section>

      <ImportHistory imports={imports} isLoading={isLoadingHistory} error={historyError} />
    </main>
  )
}

export default ImportPage
