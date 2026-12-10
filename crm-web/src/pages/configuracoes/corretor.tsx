import { useCallback, useEffect, useState } from 'react'
import LeadAlertCard from '@/components/settings/lead-alert-card'
import { LoadErrorBanner } from '@/components/settings/load-state'
import PasswordCard from '@/components/settings/password-card'
import ProfileCard from '@/components/settings/profile-card'
import SecurityCard from '@/components/settings/security-card'
import { apiGet } from '@/services/api'
import { getAccess, getSession } from '@/services/session.service'
import { fetchManagerProfile } from '@/services/settings.service'
import type { ManagerProfile, UserAccount } from '@/types/settings'
import { FormSkeleton } from '@/components/ui/skeleton'

interface BrokerSettingsData {
  profile: ManagerProfile
  account: UserAccount | null
}

/**
 * "Configurações da Conta" do corretor (modelo `corretores/configuracoes`): perfil, senha, alerta de lead e
 * segurança. Sem as configurações do sistema (contas, convites, roleta, Meta Ads), que são da gerência.
 */
function BrokerSettingsPage() {
  const userId = String(getSession()?.id ?? '')
  const accountId = getAccess()?.accountId ?? null
  const [data, setData] = useState<BrokerSettingsData | null>(null)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let isCancelled = false
    Promise.all([
      fetchManagerProfile(userId),
      accountId ? apiGet<UserAccount>(`/accounts/${accountId}`).catch(() => null) : Promise.resolve(null),
    ])
      .then(([profile, account]) => {
        if (isCancelled) return
        setData({ profile, account })
        setVersion((current) => current + 1)
        setError(false)
      })
      .catch(() => {
        if (!isCancelled) setError(true)
      })
    return () => {
      isCancelled = true
    }
  }, [userId, accountId, reloadKey])

  const reload = useCallback(() => {
    setError(false)
    setReloadKey((key) => key + 1)
  }, [])

  return (
    <main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
              settings
            </span>
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">Configurações da Conta</h1>
            <span className="px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary font-body text-label-sm">
              Corretor
            </span>
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-3xl text-pretty">
            Consulte as informações do seu perfil profissional e atualize sua senha de acesso.
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          className="self-start xl:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-container-low font-body text-label-md shadow-sm transition-colors"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">refresh</span>
          <span>Atualizar</span>
        </button>
      </header>

      {error && (
        <LoadErrorBanner
          message="Não foi possível carregar seus dados. Confirme se a API do CRM (crm-app) está em execução."
          onRetry={reload}
        />
      )}
      {!data && !error && <FormSkeleton label="Carregando configurações..." sections={3} />}

      {data && (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <ProfileCard
              key={`profile-${version}`}
              profile={data.profile}
              onSaved={(profile) => setData((current) => current && { ...current, profile })}
              broker={{
                startDate: data.account?.createdAt ?? null,
                isActive: (data.account?.status ?? 'ativo') === 'ativo',
              }}
            />
            <PasswordCard userId={data.profile.id} isBrokerView />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <LeadAlertCard />
            <SecurityCard isBrokerView />
          </div>
        </>
      )}
    </main>
  )
}

export default BrokerSettingsPage
