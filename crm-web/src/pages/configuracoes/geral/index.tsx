import { useCallback } from 'react'
import AccountsTable from '../../../components/settings/accounts-table'
import InviteCodesCard from '../../../components/settings/invite-codes-card'
import { LoadErrorBanner, LoadingState } from '../../../components/settings/load-state'
import MetaAdsSection from '../../../components/settings/meta-ads-section'
import PasswordCard from '../../../components/settings/password-card'
import ProfileCard from '../../../components/settings/profile-card'
import RouletteSection from '../../../components/settings/roulette-section'
import SecurityCard from '../../../components/settings/security-card'
import { useSettingsData } from '../../../components/settings/use-settings-data'
import { getSession } from '../../../services/session.service'
import { fetchGeneralSettings } from '../../../services/settings.service'
import type { UserAccount } from '../../../types/settings'

function GeneralSettingsPage() {
  const userId = String(getSession()?.id ?? '')
  const load = useCallback(() => fetchGeneralSettings(userId), [userId])
  const { data, version, error, retry, setData } = useSettingsData(load)

  const handleAccountChange = useCallback(
    (account: UserAccount) =>
      setData((current) => ({
        ...current,
        accounts: current.accounts.map((item) => (item.id === account.id ? account : item)),
      })),
    [setData],
  )

  if (!data) {
    return error ? (
      <LoadErrorBanner
        message="Não foi possível carregar as configurações. Confirme se a API mock (json-server) está em execução."
        onRetry={retry}
      />
    ) : (
      <LoadingState label="Carregando configurações..." />
    )
  }

  return (
    <>
      {error && (
        <LoadErrorBanner message="Não foi possível atualizar os dados. Exibindo a última versão carregada." onRetry={retry} />
      )}

      <div className="flex items-center gap-2 pt-1">
        <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
          shield_person
        </span>
        <h2 className="font-headline text-headline-md text-light-on-surface">Política e Credenciais de Acesso</h2>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <ProfileCard
          key={`profile-${version}`}
          profile={data.profile}
          onSaved={(profile) => setData((current) => ({ ...current, profile }))}
        />
        <PasswordCard userId={data.profile.id} email={data.profile.email} />
      </div>

      <AccountsTable accounts={data.accounts} currentUserId={userId} onAccountChange={handleAccountChange} />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <InviteCodesCard codes={data.inviteCodes} />
        <SecurityCard />
      </div>

      <RouletteSection
        key={`roulette-${version}`}
        accounts={data.accounts}
        day={data.rouletteDay}
        poolLeads={data.poolLeads}
        onDayChange={(rouletteDay) => setData((current) => ({ ...current, rouletteDay }))}
        onLeadsDistributed={(leadIds) =>
          setData((current) => ({
            ...current,
            poolLeads: current.poolLeads.filter((lead) => !leadIds.includes(lead.id)),
          }))
        }
      />

      <MetaAdsSection
        key={`meta-${version}`}
        settings={data.metaAds}
        onSettingsChange={(metaAds) => setData((current) => ({ ...current, metaAds }))}
      />
    </>
  )
}

export default GeneralSettingsPage
