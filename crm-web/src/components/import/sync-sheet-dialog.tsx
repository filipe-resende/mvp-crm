import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { fetchLeadImport, fetchLeadImports, requestMetaAdsSync } from '@/services/lead-import.service'
import { fetchRouletteDay } from '@/services/roulette.service'
import { fetchMetaAdsSettings, testMetaAdsConnection, updateMetaAdsSettings } from '@/services/settings.service'
import type { LeadImport } from '@/types/lead-import'
import type { MetaAdsConnectionTest, MetaAdsSettings, RouletteDay } from '@/types/settings'
import { formatSyncDateTime, parseSheetId } from '@/utils/meta-ads'
import { isBrokerUser, seesAllTeams } from '@/services/session.service'
import { getTodayDate, isRouletteRunning } from '@/utils/roulette'
import SyncProgress, { type SyncWatchState } from './sync-progress'

// Classes copiadas do modelo pages_models/gerencia/sincroniza_planilha.

/** Intervalo da consulta do andamento e o tempo máximo que a tela acompanha o pedido. */
const POLL_INTERVAL_MS = 1500
const MAX_WATCH_MS = 90_000

function isRunning(request: LeadImport): boolean {
  return request.status === 'pendente' || request.status === 'processando'
}

const outlineButtonClass =
  'inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface font-body text-label-md font-semibold hover:bg-light-surface-container-low transition-colors disabled:opacity-60'

const primaryButtonClass =
  'inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md font-semibold shadow-sm hover:bg-light-primary-container transition-colors disabled:opacity-60 disabled:hover:bg-light-primary'

const smallButtonClass =
  'px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low transition-colors disabled:opacity-60'

const credentialBoxClass =
  'p-3.5 rounded-lg bg-light-surface-container-low/80 border border-light-outline-variant/40 flex flex-col gap-1 min-w-0'

const credentialLabelClass = 'font-body text-label-smr text-light-on-surface-variant'

/** Colunas da planilha do Meta Ads e o campo do lead preenchido por cada uma (texto do modelo). */
const COLUMN_MAPPING: { column: string; field: string; note?: string }[] = [
  { column: 'campaign_name', field: 'Região', note: '(Coluna H; ou tabela de conversão para códigos c:XXXX)' },
  { column: 'qual_o_seu_objetivo_?', field: 'Finalidade', note: '(Moradia / Investimento)' },
  { column: 'número_do_whatsapp', field: 'Telefone Principal', note: '(+55...)' },
  { column: 'full_name', field: 'Nome Completo' },
  { column: 'email', field: 'E-mail' },
  { column: 'para_analise_de_financiamento', field: 'Renda Mensal' },
]

type StatusTone = 'ready' | 'pending' | 'error'

const STATUS_BADGE: Record<StatusTone, { className: string; icon: string; label: string }> = {
  ready: {
    className: 'bg-success-container text-on-success-container border-success/30',
    icon: 'check_circle',
    label: 'Pronta para sincronizar',
  },
  pending: {
    className: 'bg-warning-container text-on-warning-container border-warning/40',
    icon: 'warning',
    label: 'Configuração pendente',
  },
  error: {
    className: 'bg-light-error-container text-light-on-error-container border-light-error/30',
    icon: 'error',
    label: 'Falha na conexão',
  },
}

interface ConfigDraft {
  sheetId: string
}

type ConfigErrors = Partial<Record<keyof ConfigDraft, string>>

interface SyncSheetDialogProps {
  onClose: () => void
  /** "Gerenciar Roleta": quem abre o modal decide (ex.: fecha este e abre a Roleta do Dia). Sem ele, o botão some. */
  onManageRoulette?: () => void
}

/**
 * Modal "Sincronizar Planilha Google" (modelo `gerencia/sincroniza_planilha`): planilha do Meta Ads da equipe, o
 * e-mail da service account do sistema (com quem o gerente compartilha a planilha), teste de conexão, situação da
 * Roleta do Dia e o pedido de sincronização. A leitura da planilha e a criação dos leads ficam no backend.
 * Quem vê todas as equipes escolhe a equipe no próprio modal. O corretor só consulta e pede a sincronização: não
 * configura a planilha nem testa a conexão (a API recusa).
 */
function SyncSheetDialog({ onClose, onManageRoulette }: SyncSheetDialogProps) {
  const [settings, setSettings] = useState<MetaAdsSettings | null>(null)
  const [rouletteDay, setRouletteDay] = useState<RouletteDay | null>(null)
  const [lastRequest, setLastRequest] = useState<LeadImport | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const [draft, setDraft] = useState<ConfigDraft | null>(null)
  const [configErrors, setConfigErrors] = useState<ConfigErrors>({})
  const [configError, setConfigError] = useState<string | null>(null)
  const [isSavingConfig, setIsSavingConfig] = useState(false)

  const [testResult, setTestResult] = useState<MetaAdsConnectionTest | null>(null)
  const [testError, setTestError] = useState<string | null>(null)
  const [isTesting, setIsTesting] = useState(false)

  const [isSyncing, setIsSyncing] = useState(false)
  const [syncFeedback, setSyncFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  // Pedido feito agora, acompanhado até terminar (etapas + console com o registro do servidor).
  const [liveRequest, setLiveRequest] = useState<LeadImport | null>(null)
  const [watch, setWatch] = useState<SyncWatchState>('acompanhando')
  const watchStartedAt = useRef(0)

  const isBusy = isSavingConfig || isTesting || isSyncing
  const isReadOnly = isBrokerUser()
  // Gerente regional, diretor e superadmin: a planilha é de uma equipe, escolhida aqui (gerente e corretor usam a deles).
  // Conta agregadora (regional, diretor, superadmin): sincroniza as planilhas de todas as equipes de uma vez, sem
  // escolher equipe; configurar a planilha fica com o gerente de cada equipe.
  const isAllTeams = seesAllTeams()
  const [copied, setCopied] = useState(false)
  const isWatching = liveRequest !== null && isRunning(liveRequest) && watch === 'acompanhando'

  // Acompanha o pedido: consulta o andamento até o servidor concluir (ou falhar), ou até o tempo máximo da tela.
  useEffect(() => {
    if (!liveRequest || !isRunning(liveRequest) || watch !== 'acompanhando') return
    let isCancelled = false
    const timer = window.setTimeout(() => {
      fetchLeadImport(liveRequest.id)
        .then((next) => {
          if (isCancelled) return
          setLiveRequest(next)
          if (!isRunning(next)) {
            setLastRequest(next)
            setReloadKey((key) => key + 1) // atualiza a "Última sincronização"
          } else if (Date.now() - watchStartedAt.current > MAX_WATCH_MS) {
            setWatch('tempo-esgotado')
          }
        })
        .catch(() => {
          // Falha de rede numa consulta: tenta de novo no próximo intervalo, até o tempo máximo.
          if (isCancelled) return
          if (Date.now() - watchStartedAt.current > MAX_WATCH_MS) setWatch('tempo-esgotado')
          else setLiveRequest((current) => (current ? { ...current } : current))
        })
    }, POLL_INTERVAL_MS)
    return () => {
      isCancelled = true
      window.clearTimeout(timer)
    }
  }, [liveRequest, watch])

  useEffect(() => {
    if (isAllTeams) return
    let isCancelled = false
    Promise.all([fetchMetaAdsSettings(), fetchRouletteDay(getTodayDate()), fetchLeadImports()])
      .then(([loadedSettings, loadedDay, imports]) => {
        if (isCancelled) return
        setSettings(loadedSettings)
        setRouletteDay(loadedDay)
        setLastRequest(
          imports.find((item) => item.source === 'meta-ads') ?? null,
        )
        setLoadError(false)
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [reloadKey, isAllTeams])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || isBusy) return
      if (draft) setDraft(null)
      else onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isBusy, draft, onClose])

  const isConfigured = Boolean(settings?.sheetId)
  const statusTone: StatusTone = !isConfigured ? 'pending' : testResult && !testResult.success ? 'error' : 'ready'
  const status = STATUS_BADGE[statusTone]
  const rouletteRunning = isRouletteRunning(rouletteDay)
  // Todas as abas com as colunas de lead são lidas, seja qual for o nome; só as marcadas como inativas ficam de fora.
  const ignoredTabs = settings ? settings.extraTabs.filter((tab) => !tab.active).map((tab) => tab.name) : []

  // Pedido manual ainda não processado (mais recente que a última sincronização registrada).
  const pendingRequest =
    lastRequest &&
    (lastRequest.status === 'pendente' || lastRequest.status === 'processando') &&
    (!settings?.lastSync || lastRequest.requestedAt > settings.lastSync.at)
      ? lastRequest
      : null

  function startEditing() {
    if (!settings) return
    setDraft({ sheetId: settings.sheetId ?? '' })
    setConfigErrors({})
    setConfigError(null)
  }

  async function saveConfig(event: FormEvent) {
    event.preventDefault()
    if (!draft) return
    const sheetId = parseSheetId(draft.sheetId)
    const errors: ConfigErrors = {}
    if (!sheetId) errors.sheetId = 'Cole o ID ou a URL da planilha (docs.google.com/spreadsheets/d/...).'
    setConfigErrors(errors)
    if (Object.keys(errors).length > 0) return

    setIsSavingConfig(true)
    setConfigError(null)
    try {
      const saved = await updateMetaAdsSettings({ sheetId })
      setSettings(saved)
      setDraft(null)
      setTestResult(null)
      setTestError(null)
    } catch {
      setConfigError('Não foi possível salvar a configuração. Confira os dados e tente novamente.')
    } finally {
      setIsSavingConfig(false)
    }
  }

  async function copyServiceAccountEmail() {
    if (!settings?.serviceAccountEmail) return
    try {
      await navigator.clipboard.writeText(settings.serviceAccountEmail)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  // E-mail da service account do sistema: o gerente compartilha a planilha com ele (Leitor).
  const serviceAccountBox = settings && (
    <div className={credentialBoxClass}>
      <span className={credentialLabelClass}>Compartilhe a planilha com (Leitor)</span>
      {settings.serviceAccountEmail ? (
        <span className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-label-md font-semibold text-light-on-surface truncate" title={settings.serviceAccountEmail}>
            {settings.serviceAccountEmail}
          </span>
          <button type="button" onClick={copyServiceAccountEmail} className={smallButtonClass} aria-label="Copiar e-mail da service account">
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </span>
      ) : (
        <span className="font-body text-body-sm text-light-error">Chave da service account não instalada no servidor.</span>
      )}
    </div>
  )

  async function runTest() {
    setIsTesting(true)
    setTestResult(null)
    setTestError(null)
    try {
      setTestResult(await testMetaAdsConnection())
    } catch {
      setTestError('Não foi possível executar o teste. Verifique se a API está no ar e tente novamente.')
    } finally {
      setIsTesting(false)
    }
  }

  async function requestSync() {
    setIsSyncing(true)
    setSyncFeedback(null)
    try {
      const request = await requestMetaAdsSync()
      // O serviço em segundo plano é acordado pelo pedido; a tela acompanha o andamento até terminar.
      watchStartedAt.current = Date.now()
      setWatch('acompanhando')
      setLiveRequest(request)
      setLastRequest(request)
    } catch {
      setSyncFeedback({ tone: 'error', text: 'Não foi possível solicitar a sincronização. Tente novamente.' })
    } finally {
      setIsSyncing(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 lg:p-8 bg-light-surface-container-high/70 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isBusy) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sync-sheet-title"
        className="relative w-full max-w-3xl max-h-full rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-2xl overflow-hidden flex flex-col"
      >
        <header className="px-6 py-5 border-b border-light-outline-variant/40 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-success-container text-on-success-container border border-success/30 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">description</span>
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 id="sync-sheet-title" className="font-headline text-headline-md text-light-on-surface">
                  Sincronizar Planilha Google
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm font-semibold">
                  Ponte Meta Ads
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant leading-snug">
                Importa automaticamente os cadastros dos formulários de campanhas do Meta Ads direto da planilha para o
                pipeline do CRM.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar modal"
            onClick={onClose}
            disabled={isBusy}
            className="w-8 h-8 rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface inline-flex items-center justify-center transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">close</span>
          </button>
        </header>

        <div className="p-6 flex flex-col gap-4 bg-light-background/40 overflow-y-auto">
          {loadError && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-md bg-light-error-container text-light-on-error-container border border-light-error/30">
              <span className="font-body text-body-sm">Não foi possível carregar a configuração da integração.</span>
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="px-3 py-1.5 rounded-md bg-light-error text-light-on-error font-body text-label-md hover:opacity-90"
              >
                Tentar novamente
              </button>
            </div>
          )}
          {isAllTeams && (
            <section
              aria-label="Todas as equipes"
              className="p-5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 flex flex-col gap-2"
            >
              <h3 className="font-headline text-title-md text-light-on-surface">Sincronizar todas as equipes</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                Lê as planilhas do Meta de todas as equipes. Cada lead entra na equipe dona da planilha, e você vê todos
                no pipeline. A planilha de cada equipe é configurada pelo gerente dela.
              </p>
              {syncFeedback && (
                <p
                  role={syncFeedback.tone === 'error' ? 'alert' : 'status'}
                  className={`font-body text-body-sm ${syncFeedback.tone === 'error' ? 'text-light-error' : 'text-success'}`}
                >
                  {syncFeedback.text}
                </p>
              )}
              {liveRequest && <SyncProgress request={liveRequest} isLive watch={watch} />}
            </section>
          )}
          {!isAllTeams && !loadError && !settings && (
            <p className="py-10 text-center font-body text-body-sm text-light-on-surface-variant">Carregando configuração...</p>
          )}

          {settings && (
            <>
              <section
                aria-label="Status da Conexão Backend"
                className="p-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/50 shadow-sm flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-title-md text-on-warning-container" aria-hidden="true">settings</span>
                    <h3 className="font-headline text-title-md text-light-on-surface">Status da Conexão Backend</h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      role="status"
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-body text-label-sm font-semibold ${status.className}`}
                    >
                      <span className="material-symbols-outlined text-body-sm" aria-hidden="true">{status.icon}</span>
                      <span>{status.label}</span>
                    </span>
                    {!draft && !isReadOnly && (
                      <button type="button" onClick={startEditing} disabled={isBusy} className={smallButtonClass}>
                        Configurar
                      </button>
                    )}
                  </div>
                </div>

                {draft ? (
                  <form noValidate onSubmit={saveConfig} className="flex flex-col gap-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className={credentialBoxClass}>
                        <span className={credentialLabelClass}>ID da Planilha (Sheet ID)</span>
                        <input
                          type="text"
                          value={draft.sheetId}
                          onChange={(event) => setDraft({ ...draft, sheetId: event.target.value })}
                          placeholder="ID ou URL da planilha"
                          aria-invalid={Boolean(configErrors.sheetId)}
                          autoFocus
                          className={`w-full px-2.5 py-1.5 rounded-md ${configErrors.sheetId ? 'border-light-error' : 'border-light-outline-variant/60'} bg-light-surface-container-lowest font-mono text-label-md text-light-on-surface focus:border-light-primary focus:ring-light-primary`}
                        />
                        {configErrors.sheetId && (
                          <span className="font-body text-label-sm text-light-error">{configErrors.sheetId}</span>
                        )}
                      </label>
                      {serviceAccountBox}
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Cole o link da planilha da sua equipe e compartilhe-a com o e-mail ao lado (permissão de Leitor).
                      O CRM lê a planilha a cada minuto.
                    </p>
                    {configError && <p role="alert" className="font-body text-body-sm text-light-error">{configError}</p>}
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setDraft(null)} disabled={isSavingConfig} className={smallButtonClass}>
                        Cancelar
                      </button>
                      <button type="submit" disabled={isSavingConfig} className={`${primaryButtonClass} px-3 py-1.5`}>
                        {isSavingConfig ? 'Salvando...' : 'Salvar configuração'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className={credentialBoxClass}>
                      <span className={credentialLabelClass}>ID da Planilha (Sheet ID)</span>
                      <span className="font-mono text-label-md font-semibold text-light-on-surface truncate" title={settings.sheetId ?? undefined}>
                        {settings.sheetId ?? (isReadOnly ? 'Não configurado: peça ao seu gerente' : 'Não configurado')}
                      </span>
                    </div>
                    {!isReadOnly && serviceAccountBox}
                  </div>
                )}

                <div className="flex flex-col gap-1 font-body text-body-sm text-light-on-surface-variant">
                  {settings.lastSync ? (
                    <p>
                      Última sincronização:{' '}
                      <strong className="font-semibold text-light-on-surface tabular-nums">
                        {formatSyncDateTime(settings.lastSync.at)}
                      </strong>{' '}
                      ({settings.lastSync.imported} {settings.lastSync.imported === 1 ? 'lead importado' : 'leads importados'}
                      {settings.lastSync.duplicated > 0 && `, ${settings.lastSync.duplicated} já existentes`}
                      {settings.lastSync.errors > 0 && `, ${settings.lastSync.errors} com erro`}) · {settings.lastSync.mode}
                    </p>
                  ) : (
                    <p>Nenhuma sincronização realizada ainda.</p>
                  )}
                  {settings.lastSync?.message && (
                    <p className={settings.lastSync.imported === 0 && settings.lastSync.errors > 0 ? 'text-light-error' : 'text-on-warning-container'}>
                      {settings.lastSync.message}
                    </p>
                  )}
                  {pendingRequest && (
                    <p className="text-on-warning-container">
                      Sincronização manual solicitada em{' '}
                      <strong className="font-semibold tabular-nums">{formatSyncDateTime(pendingRequest.requestedAt)}</strong>{' '}
                      aguardando processamento.
                    </p>
                  )}
                </div>

                <div className="pt-3.5 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-body text-body-sm text-light-on-surface-variant">
                    <span
                      className={`material-symbols-outlined text-title-md ${rouletteRunning ? 'text-on-warning-container' : 'text-light-error'}`}
                      aria-hidden="true"
                    >
                      {rouletteRunning ? 'sync' : 'sync_disabled'}
                    </span>
                    {rouletteRunning ? (
                      <span>
                        Distribuição por <strong className="font-semibold text-light-on-surface">Roleta do Dia</strong> ativa na
                        sincronização.
                      </span>
                    ) : (
                      <span>
                        <strong className="font-semibold text-light-on-surface">Roleta do Dia</strong>{' '}
                        {rouletteDay && !rouletteDay.isActive ? 'pausada' : 'sem corretores hoje'}: os novos leads ficam no
                        pool (Encaminhar).
                      </span>
                    )}
                  </div>
                  {onManageRoulette && (
                    <button
                      type="button"
                      onClick={onManageRoulette}
                      disabled={isBusy}
                      className="px-3.5 py-1.5 rounded-md bg-success-container/50 border border-success/40 text-on-success-container font-body text-label-md font-semibold hover:bg-success-container transition-colors disabled:opacity-60"
                    >
                      Gerenciar Roleta
                    </button>
                  )}
                </div>
              </section>

              {(testResult || testError) && (
                <section
                  aria-label="Resultado do teste de conexão"
                  role="status"
                  className={`p-4 rounded-xl border flex flex-col gap-2.5 ${
                    testResult?.success
                      ? 'bg-success-container/40 border-success/30'
                      : 'bg-light-error-container/60 border-light-error/30'
                  }`}
                >
                  <p className={`inline-flex items-start gap-2 font-body text-body-sm ${testResult?.success ? 'text-on-success-container' : 'text-light-on-error-container'}`}>
                    <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                      {testResult?.success ? 'check_circle' : 'error'}
                    </span>
                    <span>{testResult?.message ?? testError}</span>
                  </p>
                  {testResult && testResult.tabs.length > 0 && (
                    <ul className="flex flex-col gap-1.5 font-body text-body-sm text-light-on-surface">
                      {testResult.tabs.map((tab) => (
                        <li key={tab.name} className="flex flex-col gap-0.5">
                          <span>
                            <strong className="font-semibold">Aba {tab.name}:</strong>{' '}
                            {tab.imported
                              ? tab.headers.length > 0
                                ? `será importada (${tab.headers.length} coluna(s) no cabeçalho).`
                                : 'será importada (sem cabeçalho: nome e contato identificados pelo conteúdo).'
                              : 'será pulada: não encontramos leads com nome e telefone/e-mail.'}
                          </span>
                          {tab.imported && tab.missingColumns.length > 0 && (
                            <span className="text-on-warning-container">
                              Colunas não encontradas (os campos ficam em branco):{' '}
                              <span className="font-mono text-label-sm">{tab.missingColumns.join(', ')}</span>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              <section
                aria-label="Mapeamento Automático da Planilha Meta Ads"
                className="p-5 rounded-xl bg-light-surface-container-low/70 border border-light-outline-variant/50 flex flex-col gap-3"
              >
                <h3 className="font-headline text-title-md text-light-on-surface">
                  Mapeamento Automático da Planilha Meta Ads (Coluna H / campaign_name):
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 font-body text-body-sm text-light-on-surface-variant">
                  {COLUMN_MAPPING.map((item) => (
                    <p key={item.column}>
                      • <span className="font-mono text-label-sm">{item.column}</span> →{' '}
                      <strong className="font-semibold text-light-on-surface">{item.field}</strong>
                      {item.note && ` ${item.note}`}
                    </p>
                  ))}
                </div>

                <p className="pt-1 font-body text-body-sm text-light-on-surface-variant">
                  Origem do lead: <strong className="font-semibold text-on-warning-container">Meta ADS</strong> | Estágio
                  inicial: <strong className="font-semibold text-light-primary">Encaminhar (encaminhar)</strong>
                  {' '}| Abas lidas:{' '}
                  <strong className="font-semibold text-light-on-surface">
                    todas as que têm leads com nome e telefone/e-mail, com ou sem cabeçalho
                  </strong>
                  {ignoredTabs.length > 0 && <> (exceto {ignoredTabs.join(', ')})</>}
                </p>
              </section>

              {syncFeedback && (
                <p
                  role={syncFeedback.tone === 'error' ? 'alert' : 'status'}
                  className={`font-body text-body-sm ${syncFeedback.tone === 'error' ? 'text-light-error' : 'text-success'}`}
                >
                  {syncFeedback.text}
                </p>
              )}

              {liveRequest ? (
                <SyncProgress request={liveRequest} isLive watch={watch} />
              ) : (
                lastRequest &&
                !isRunning(lastRequest) &&
                (lastRequest.log?.length ?? 0) > 0 && <SyncProgress request={lastRequest} isLive={false} watch={watch} />
              )}
            </>
          )}
        </div>

        <footer className="px-6 py-4 bg-light-surface-container-lowest border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-3">
          {isReadOnly ? (
            <span />
          ) : (
            <button
              type="button"
              onClick={runTest}
              disabled={!settings || !isConfigured || Boolean(draft) || isBusy}
              title={!isConfigured ? 'Configure a planilha e a service account primeiro' : undefined}
              className={outlineButtonClass}
            >
              <span className={`material-symbols-outlined text-title-md${isTesting ? ' animate-spin' : ''}`} aria-hidden="true">
                {isTesting ? 'progress_activity' : 'visibility'}
              </span>
              <span>{isTesting ? 'Testando...' : 'Testar Conexão'}</span>
            </button>
          )}

          <div className="flex items-center gap-2.5">
            <button type="button" onClick={onClose} disabled={isBusy} className={outlineButtonClass}>
              Fechar
            </button>
            <button
              type="button"
              onClick={requestSync}
              disabled={isAllTeams ? isBusy || isWatching : !settings || !isConfigured || Boolean(draft) || isBusy || isWatching}
              className={primaryButtonClass}
            >
              <span className={`material-symbols-outlined text-title-md${isSyncing || isWatching ? ' animate-spin' : ''}`} aria-hidden="true">
                sync
              </span>
              <span>
                {isSyncing
                  ? 'Solicitando...'
                  : isWatching
                    ? 'Sincronizando...'
                    : isAllTeams
                      ? 'Sincronizar Todas'
                      : 'Sincronizar Planilha Agora'}
              </span>
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  )
}

export default SyncSheetDialog
