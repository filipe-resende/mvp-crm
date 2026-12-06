import { Link } from 'react-router'
import type { InviteCode } from '../../types/settings'
import { isInviteAvailable as isAvailable } from '../../utils/invite-codes'
import { cardClass } from './settings-styles'

const RECENT_CODES_LIMIT = 3

function InviteCodesCard({ codes }: { codes: InviteCode[] }) {
  const defaultCode = codes.find((code) => code.isDefault) ?? null
  const availableCount = codes.filter(isAvailable).length
  const totalSignups = codes.reduce((total, code) => total + code.uses, 0)

  return (
    <section className={`xl:col-span-7 ${cardClass} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-headline text-headline-md text-light-on-surface">Códigos de Convite do Sistema</h2>
        <Link to="/equipe?aba=convites" className="font-body text-label-md text-light-primary hover:underline">
          Gerenciar e emitir novos convites na aba Equipe
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/50 flex flex-col gap-1">
          <span className="font-body text-label-sm text-light-on-surface-variant">Código de Convite Padrão</span>
          {defaultCode ? (
            <>
              <span className="font-mono text-title-md text-light-on-surface font-semibold">{defaultCode.code}</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Oficial (Até {defaultCode.maxUses} usos)
              </span>
              <span
                className={`font-body text-label-sm tabular-nums ${isAvailable(defaultCode) ? 'text-light-on-surface-variant' : 'text-light-error'}`}
              >
                Utilizações: {defaultCode.uses}/{defaultCode.maxUses} usos
              </span>
            </>
          ) : (
            <span className="font-body text-body-sm text-light-on-surface-variant">Nenhum código padrão definido.</span>
          )}
        </div>

        <div className="p-3.5 rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/50 flex flex-col gap-1">
          <span className="font-body text-label-sm text-light-on-surface-variant">Convites Ativos Disponíveis</span>
          <span className="font-headline text-headline-lg text-light-primary tabular-nums">{availableCount}</span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Códigos ativos e com vagas de cadastro disponíveis (até 10 usos cada).
          </span>
        </div>

        <div className="p-3.5 rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/50 flex flex-col gap-1">
          <span className="font-body text-label-sm text-light-on-surface-variant">Cadastros Realizados por Convite</span>
          <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">{totalSignups}</span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Total de cadastros de corretores realizados através de códigos de convite.
          </span>
        </div>
      </div>

      <p className="font-body text-body-sm text-light-on-surface-variant">
        Código oficial utilizado para onboarding de novos corretores da equipe.
      </p>

      <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant/40">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-body text-title-md text-light-on-surface">Últimos Códigos Registrados</span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Para revogar ou criar novos códigos, acesse a aba Equipe.
          </span>
        </div>

        {codes.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant">Nenhum código registrado.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {codes.slice(0, RECENT_CODES_LIMIT).map((code) => {
              const available = isAvailable(code)
              return (
                <div
                  key={code.id}
                  className="p-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 flex items-center justify-between gap-2"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-mono text-label-lg text-light-on-surface font-semibold truncate">{code.code}</span>
                    <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {code.uses}/{code.maxUses} usos • {available ? 'Disponível' : 'Esgotado'}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-body text-label-sm ${available ? 'bg-success-container text-on-success-container' : 'bg-light-error-container text-light-on-error-container'}`}
                  >
                    {available ? 'Ativo' : 'Esgotado'}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

export default InviteCodesCard
