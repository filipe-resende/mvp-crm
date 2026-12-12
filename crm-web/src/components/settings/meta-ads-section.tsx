import { useState, type FormEvent } from 'react'
import { requestMetaAdsSync } from '@/services/lead-import.service'
import { updateMetaAdsSettings } from '@/services/settings.service'
import type { CampaignRegion, MetaAdsSettings, SheetTab } from '@/types/settings'
import { formatDateTime } from '@/utils/format'
import { normalizeTabName, parseCampaignRegion } from '@/utils/meta-ads'
import { cardClass, compactInputClass, smallButtonClass } from './settings-styles'
import StatusMessage, { type StatusFeedback } from './status-message'

const panelClass = 'p-4 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/50 flex flex-col gap-3'
const saveButtonClass =
  'shrink-0 px-3 py-1 rounded-sm bg-light-primary text-light-on-primary font-body text-label-sm hover:opacity-90 disabled:opacity-60'
const addButtonClass =
  'shrink-0 px-3 py-1.5 rounded-md bg-accent text-white font-body text-label-md font-semibold disabled:opacity-60'
const iconButtonClass =
  'w-7 h-7 inline-flex items-center justify-center rounded-sm text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-error'

const BACKEND_ONLY_MESSAGE = 'Esta ação depende da integração do backend com o Meta e estará disponível em breve.'

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

interface CopyCardProps {
  title: string
  value: string
  description: string
  onCopy: (label: string, value: string) => void
}

function CopyCard({ title, value, description, onCopy }: CopyCardProps) {
  return (
    <div className="p-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 flex flex-col gap-1.5 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="font-body text-label-md text-light-on-surface font-medium">{title}</span>
        <button type="button" onClick={() => onCopy(title, value)} className={smallButtonClass}>
          Copiar
        </button>
      </div>
      <span className="font-mono text-body-sm text-light-primary break-all">{value}</span>
      <span className="font-body text-body-sm text-light-on-surface-variant">{description}</span>
    </div>
  )
}

interface MetaAdsSectionProps {
  settings: MetaAdsSettings
  onSettingsChange: (settings: MetaAdsSettings) => void
}

function MetaAdsSection({ settings, onSettingsChange }: MetaAdsSectionProps) {
  const [tabs, setTabs] = useState<SheetTab[]>(settings.extraTabs)
  const [newTab, setNewTab] = useState('')
  const [regions, setRegions] = useState<CampaignRegion[]>(settings.campaignRegions)
  const [newRegion, setNewRegion] = useState('')
  const [busy, setBusy] = useState<'sync' | 'tabs' | 'regions' | null>(null)
  const [syncFeedback, setSyncFeedback] = useState<StatusFeedback | null>(null)
  const [tabsFeedback, setTabsFeedback] = useState<StatusFeedback | null>(null)
  const [regionsFeedback, setRegionsFeedback] = useState<StatusFeedback | null>(null)
  const [oauthFeedback, setOauthFeedback] = useState<StatusFeedback | null>(null)

  const tabsDirty = !sameJson(tabs, settings.extraTabs)
  const regionsDirty = !sameJson(regions, settings.campaignRegions)
  const oauthRedirectUri = `${window.location.origin}${settings.oauthRedirectPath}`
  const lastSync = settings.lastSync

  async function handleSync() {
    setBusy('sync')
    setSyncFeedback(null)
    try {
      // Sem equipe (conta agregadora): sincroniza as planilhas de todas as equipes.
      await requestMetaAdsSync(settings.managerId ?? undefined)
      setSyncFeedback({
        tone: 'success',
        text: 'Sincronização solicitada. O resultado aparecerá aqui e em Importar após o processamento.',
      })
    } catch {
      setSyncFeedback({ tone: 'error', text: 'Não foi possível solicitar a sincronização. Tente novamente.' })
    } finally {
      setBusy(null)
    }
  }

  function handleAddTab(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = normalizeTabName(newTab)
    if (!name) return
    const exists = [settings.mainTab, ...tabs.map((tab) => tab.name)].some(
      (tabName) => tabName.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'),
    )
    if (exists) {
      setTabsFeedback({ tone: 'error', text: `A aba "${name}" já está cadastrada.` })
      return
    }
    // Todas as abas com colunas de lead já são lidas: cadastrar uma aba aqui serve para ignorá-la (nasce inativa).
    setTabs((current) => [...current, { name, active: false }])
    setNewTab('')
    setTabsFeedback(null)
  }

  function toggleTab(name: string) {
    setTabs((current) => current.map((tab) => (tab.name === name ? { ...tab, active: !tab.active } : tab)))
    setTabsFeedback(null)
  }

  function removeTab(name: string) {
    setTabs((current) => current.filter((tab) => tab.name !== name))
    setTabsFeedback(null)
  }

  function handleAddRegion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = parseCampaignRegion(newRegion)
    if (!parsed) {
      setRegionsFeedback({ tone: 'error', text: 'Use o formato "c:código → Região".' })
      return
    }
    if (regions.some((item) => item.code === parsed.code)) {
      setRegionsFeedback({ tone: 'error', text: `O código ${parsed.code} já possui correspondência.` })
      return
    }
    setRegions((current) => [...current, parsed])
    setNewRegion('')
    setRegionsFeedback(null)
  }

  function removeRegion(code: string) {
    setRegions((current) => current.filter((item) => item.code !== code))
    setRegionsFeedback(null)
  }

  async function save(
    kind: 'tabs' | 'regions',
    changes: Partial<Pick<MetaAdsSettings, 'extraTabs' | 'campaignRegions'>>,
    setFeedback: (feedback: StatusFeedback) => void,
  ) {
    setBusy(kind)
    try {
      onSettingsChange(await updateMetaAdsSettings(changes))
      setFeedback({ tone: 'success', text: 'Alterações salvas.' })
    } catch {
      setFeedback({ tone: 'error', text: 'Não foi possível salvar. Tente novamente.' })
    } finally {
      setBusy(null)
    }
  }

  async function handleCopy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setOauthFeedback({ tone: 'success', text: `${label} copiado(a) para a área de transferência.` })
    } catch {
      setOauthFeedback({ tone: 'error', text: 'Não foi possível copiar. Selecione o texto e copie manualmente.' })
    }
  }

  return (
    <section className={`${cardClass} flex flex-col gap-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-headline text-headline-md text-light-on-surface">Integração Meta Ads (Facebook Lead Ads)</h2>
          <span className="px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-mono text-label-sm">
            {settings.apiVersion} Leadgen
          </span>
        </div>
        <span className="font-mono text-label-md text-light-on-surface-variant tabular-nums">App ID: {settings.appId}</span>
      </div>

      <div className="p-4 rounded-md bg-success-container/35 border border-success/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-body text-title-md text-light-on-surface font-semibold">
              Ponte Alternativa Ativa: Planilha Google (Meta Ads)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-sm">
              Recomendado para campanhas ativas
            </span>
            <span className="px-2 py-0.5 rounded-full bg-light-surface-container-lowest text-light-primary font-body text-label-sm">
              Sincronização Automática ({settings.syncIntervalMinutes} min)
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
            Enquanto a autorização direta do Meta App segue pendente/travada, os leads das campanhas do Meta Ads podem
            ser lidos diretamente da sua Planilha Google conectada ao formulário. O backend executa a leitura automática
            a cada {settings.syncIntervalMinutes} minutos com deduplicação por telefone e e-mail.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-body text-body-sm text-light-on-surface">
            {lastSync ? (
              <>
                <span>
                  <strong>Status da Última Sincronização:</strong>{' '}
                  <span className="font-mono tabular-nums">{formatDateTime(lastSync.at)}</span>
                </span>
                <span>
                  <strong>Resultado:</strong> {lastSync.mode} via <span className="font-mono">{lastSync.provider}</span>.
                  Importados: {lastSync.imported}, Duplicados: {lastSync.duplicated}, Erros: {lastSync.errors}
                </span>
              </>
            ) : (
              <span>Nenhuma sincronização realizada ainda.</span>
            )}
          </div>
          <StatusMessage feedback={syncFeedback} />
        </div>
        <button
          type="button"
          onClick={handleSync}
          disabled={busy === 'sync'}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md shadow-sm hover:opacity-90 transition-opacity disabled:opacity-60"
        >
          <span className={`material-symbols-outlined text-body-md ${busy === 'sync' ? 'animate-spin' : ''}`} aria-hidden="true">
            sync
          </span>
          <span>Sincronizar Planilha Agora</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`${panelClass} justify-between`}>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-body text-title-md text-light-on-surface">Abas Ignoradas da Planilha</h3>
              <button
                type="button"
                disabled={!tabsDirty || busy === 'tabs'}
                onClick={() => void save('tabs', { extraTabs: tabs }, setTabsFeedback)}
                className={saveButtonClass}
              >
                Salvar Abas
              </button>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              O sync lê todas as abas da planilha que têm as colunas de nome e telefone/e-mail na primeira linha, seja
              qual for o nome da aba. Abas sem essas colunas (resumos, painéis) são puladas sozinhas. Para o sync ignorar
              uma aba de leads (ex: uma aba de testes), cadastre o nome dela aqui e deixe Inativa.
            </p>
            <form onSubmit={handleAddTab} className="flex gap-2">
              <input
                type="text"
                value={newTab}
                onChange={(event) => setNewTab(event.target.value)}
                placeholder="Nome da aba a ignorar (ex: Testes)"
                aria-label="Nome da aba a ignorar"
                className={compactInputClass}
              />
              <button type="submit" disabled={!newTab.trim()} className={addButtonClass}>
                Ignorar aba
              </button>
            </form>
            {tabs.map((tab) => (
              <div
                key={tab.name}
                className="flex items-center justify-between gap-2 p-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50"
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-mono text-label-lg text-light-on-surface font-semibold truncate">{tab.name}</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">Aba da mesma planilha</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleTab(tab.name)}
                    title={tab.active ? 'Clique para desativar' : 'Clique para ativar'}
                    className={`px-2 py-0.5 rounded-full font-body text-label-sm ${tab.active ? 'bg-success-container text-on-success-container' : 'bg-light-surface-container-high text-light-on-surface-variant'}`}
                  >
                    {tab.active ? 'Ativa' : 'Inativa'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover aba ${tab.name}`}
                    onClick={() => removeTab(tab.name)}
                    className={iconButtonClass}
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">delete</span>
                  </button>
                </div>
              </div>
            ))}
            <StatusMessage
              feedback={tabsFeedback ?? (tabsDirty ? { tone: 'info', text: 'Alterações não salvas.' } : null)}
            />
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Após salvar, o sync automático ({settings.syncIntervalMinutes} min) e o botão &quot;Sincronizar Planilha
            Agora&quot; deixam de ler as abas Inativas. Aba Ativa nesta lista é lida normalmente.
          </p>
        </div>

        <div className={panelClass}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-body text-title-md text-light-on-surface">Tabela de Conversão: Código de Campanha → Região</h3>
            <button
              type="button"
              disabled={!regionsDirty || busy === 'regions'}
              onClick={() => void save('regions', { campaignRegions: regions }, setRegionsFeedback)}
              className={saveButtonClass}
            >
              Salvar Conversões
            </button>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Quando a coluna H da planilha trouxer apenas um identificador bruto do Meta (ex:{' '}
            <span className="font-mono">c:52643034345239</span>), o CRM consulta esta tabela e preenche a Região
            correspondente automaticamente.
          </p>
          <form onSubmit={handleAddRegion} className="flex gap-2">
            <input
              type="text"
              value={newRegion}
              onChange={(event) => setNewRegion(event.target.value)}
              placeholder="Adicionar Nova Correspondência (c:... → Região)"
              aria-label="Nova correspondência de campanha"
              className={compactInputClass}
            />
            <button type="submit" disabled={!newRegion.trim()} className={addButtonClass}>
              Adicionar
            </button>
          </form>
          <StatusMessage
            feedback={regionsFeedback ?? (regionsDirty ? { tone: 'info', text: 'Alterações não salvas.' } : null)}
          />
          <div className="overflow-x-auto rounded-md border border-light-outline-variant/50 bg-light-surface-container-lowest">
            <table className="w-full text-left border-collapse font-body text-body-sm">
              <thead>
                <tr className="border-b border-light-outline-variant/50 bg-light-surface-container-low/80 text-light-on-surface-variant text-label-sm">
                  <th className="py-2 px-3">Código da Campanha (Planilha / Coluna H)</th>
                  <th className="py-2 px-3">Região Gravada no Lead</th>
                  <th className="py-2 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/40">
                {regions.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-4 px-3 text-center text-light-on-surface-variant">
                      Nenhuma correspondência cadastrada ainda.
                    </td>
                  </tr>
                ) : (
                  regions.map((item) => (
                    <tr key={item.code}>
                      <td className="py-2 px-3 font-mono text-light-on-surface">{item.code}</td>
                      <td className="py-2 px-3 text-light-on-surface">{item.region}</td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          aria-label={`Remover correspondência ${item.code}`}
                          onClick={() => removeRegion(item.code)}
                          className={iconButtonClass}
                        >
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">delete</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="p-4 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/50 flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-body text-title-md text-light-on-surface font-semibold">
                Conexão Automática da Página do Facebook (OAuth Direto)
              </h3>
              {settings.facebookPageConnected ? (
                <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-sm">
                  Conectada
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm">
                  Não Conectada
                </span>
              )}
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant max-w-3xl">
              Para que os leads cheguem ao CRM em tempo real, a sua Página do Facebook precisa instalar este aplicativo
              através de autorização OAuth oficial com as permissões{' '}
              <span className="font-mono">pages_show_list, pages_manage_metadata, pages_read_engagement, leads_retrieval</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOauthFeedback({ tone: 'info', text: BACKEND_ONLY_MESSAGE })}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md shadow-sm hover:opacity-90 transition-opacity"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">link</span>
            <span>Conectar Página do Facebook</span>
          </button>
        </div>

        <StatusMessage feedback={oauthFeedback} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <CopyCard
            title="URL de Retorno de Chamada do Webhook (Leadgen)"
            value={settings.webhookCallbackUrl}
            description='Cole no campo "Callback URL" do produto Webhooks da Página no Meta for Developers.'
            onCopy={handleCopy}
          />
          <CopyCard
            title="URI de Redirecionamento OAuth (Valid OAuth Redirect URI)"
            value={oauthRedirectUri}
            description="Cadastre este endereço em Login do Facebook → Configurações → URIs de redirecionamento do OAuth válidos."
            onCopy={handleCopy}
          />
          <CopyCard
            title="Token de Verificação (Verify Token)"
            value={settings.verifyTokenName}
            description='Cole no campo "Verify Token" ao assinar o webhook no painel do Meta.'
            onCopy={handleCopy}
          />
          <div className="p-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-body text-label-md text-light-on-surface font-medium">App Secret do Facebook (Chave Secreta)</span>
              <button
                type="button"
                onClick={() => setOauthFeedback({ tone: 'info', text: BACKEND_ONLY_MESSAGE })}
                className={smallButtonClass}
              >
                Alterar Chave
              </button>
            </div>
            {settings.appSecretConfigured ? (
              <span className="font-body text-body-sm text-success font-medium">Configurado no Servidor ✔</span>
            ) : (
              <span className="font-body text-body-sm text-light-error font-medium">Não configurado</span>
            )}
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Obtido em Meta for Developers → Configurações do App → Básico → Chave Secreta do Aplicativo.
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/40 flex flex-col gap-1.5">
          <span className="font-body text-title-md text-light-on-surface">Como Funciona a Inscrição da Página no Leadgen:</span>
          <ol className="list-decimal list-inside space-y-1 font-body text-body-sm text-light-on-surface-variant">
            <li>
              O botão &quot;Conectar Página do Facebook&quot; abre o diálogo oficial de login do Meta solicitando
              permissões para listar suas páginas (pages_show_list), gerenciar metadados e Webhooks
              (pages_manage_metadata, pages_read_engagement) e ler dados dos leads (leads_retrieval).
            </li>
            <li>
              Após a autorização, nosso backend realiza a troca segura do code pelo token de acesso, obtém a sua lista
              de páginas comerciais e aciona automaticamente a Graph API:{' '}
              <span className="font-mono">POST /{'{page-id}'}/subscribed_apps?subscribed_fields=leadgen</span>.
            </li>
            <li>
              Com a página vinculada, todo lead submetido em qualquer formulário de anúncio é entregue instantaneamente
              na fila do CRM com origem Meta Ads e status lead_recebido, disparando o som de notificação no painel do
              Gerente.
            </li>
          </ol>
        </div>
      </div>
    </section>
  )
}

export default MetaAdsSection
