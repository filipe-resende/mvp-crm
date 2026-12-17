import { formatInteger, formatRate } from './dashboard-format'
import { MIN_VISITS_FOR_CONVERSION_AWARD, type TeamAward, type TeamAwardId, type TeamRankingRow } from './manager-metrics'

// Campeonato das Equipes (aba "Ranking de Equipes" do Dashboard): pódio num palco azul-marinho, troféus por categoria e
// a classificação com a distância para a líder. A ordem é a de `buildTeamRanking` (vendas, visitas, conversão).

function plural(count: number, one: string, many: string): string {
  return `${formatInteger(count)} ${count === 1 ? one : many}`
}

interface Medal {
  name: string
  /** Cor do metal: numeral, ícone e borda do degrau. */
  tone: string
  /** Altura do degrau (no celular os degraus ficam baixos e iguais). */
  stepHeight: string
  /** Posição no palco (2 | 1 | 3) a partir do `sm`; no DOM a ordem é a do ranking. */
  stageOrder: string
  /** O ouro sobe por último. */
  riseDelay: string
}

const MEDALS: Medal[] = [
  {
    name: 'Ouro',
    tone: 'text-[#d4a537] border-[#d4a537]',
    stepHeight: 'h-16 sm:h-44',
    stageOrder: 'sm:order-2',
    riseDelay: 'motion-safe:[animation-delay:320ms]',
  },
  {
    name: 'Prata',
    tone: 'text-[#aeb6c6] border-[#aeb6c6]',
    stepHeight: 'h-16 sm:h-32',
    stageOrder: 'sm:order-1',
    riseDelay: 'motion-safe:[animation-delay:160ms]',
  },
  {
    name: 'Bronze',
    tone: 'text-[#b9773f] border-[#b9773f]',
    stepHeight: 'h-16 sm:h-24',
    stageOrder: 'sm:order-3',
    riseDelay: '',
  },
]

function leaderNote(ranking: TeamRankingRow[]): string | null {
  const [leader, second] = ranking
  if (!leader || !second) return null
  const lead = leader.totals.sales - second.totals.sales
  if (lead > 0) return `${plural(lead, 'venda', 'vendas')} à frente da 2ª colocada`
  return 'Empatada em vendas com a 2ª colocada: lidera no desempate'
}

interface TeamPodiumProps {
  ranking: TeamRankingRow[]
  periodLabel: string
}

/** Palco do campeonato: as três primeiras equipes em degraus (2 | 1 | 3). */
export function TeamPodium({ ranking, periodLabel }: TeamPodiumProps) {
  const podium = ranking.slice(0, 3)
  const note = leaderNote(ranking)

  return (
    <section
      aria-labelledby="campeonato-title"
      className="relative overflow-hidden rounded-xl bg-ink text-dark-on-surface px-5 pt-6 pb-0 sm:px-8 sm:pt-8"
    >
      <header className="relative flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="flex flex-col gap-1">
          <h1
            id="campeonato-title"
            className="font-display text-[40px] leading-[0.95] font-extrabold tracking-tight text-white sm:text-[56px]"
          >
            Campeonato das Equipes
          </h1>
          <p className="font-body text-body-md text-dark-on-surface-variant">{periodLabel}</p>
        </div>
        <p className="max-w-xs font-body text-body-sm text-dark-on-surface-variant text-pretty">
          Vence quem vende mais. No empate, contam as visitas e depois a conversão visita → venda.
        </p>
      </header>

      {podium.length === 0 ? (
        <div className="py-14 flex flex-col items-center gap-2 text-center">
          <span className="material-symbols-outlined text-[40px] text-dark-on-surface-variant" aria-hidden="true">
            sports_score
          </span>
          <p className="font-headline text-headline-md text-white">Nenhuma equipe pontuou neste período</p>
          <p className="font-body text-body-md text-dark-on-surface-variant">
            Escolha outro período para ver a disputa.
          </p>
        </div>
      ) : (
        <ol aria-label="Pódio" className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end sm:gap-4">
          {podium.map((row, index) => {
            const medal = MEDALS[index]
            const isLeader = index === 0
            return (
              <li key={row.team.id} className={`flex flex-col ${medal.stageOrder}`}>
                <div className="flex flex-col gap-1 pb-3 sm:items-center sm:text-center">
                  <span className="inline-flex items-center gap-1.5 sm:justify-center">
                    <span className={`material-symbols-outlined icon-filled text-title-lg ${medal.tone}`} aria-hidden="true">
                      {isLeader ? 'emoji_events' : 'workspace_premium'}
                    </span>
                    <span className="font-body text-label-md text-dark-on-surface-variant">
                      {medal.name}
                      {isLeader && <span className="sr-only"> (líder)</span>}
                    </span>
                  </span>
                  <p
                    className={`font-headline font-bold text-white text-balance ${isLeader ? 'text-headline-lg' : 'text-headline-md'}`}
                  >
                    {row.team.name}
                  </p>
                  <p className="font-mono text-body-md text-white">
                    <strong className="font-semibold">{plural(row.totals.sales, 'venda', 'vendas')}</strong>
                    <span className="text-dark-on-surface-variant"> em {plural(row.totals.visits, 'visita', 'visitas')}</span>
                  </p>
                  {isLeader && note && <p className="font-body text-body-sm text-dark-warning">{note}</p>}
                </div>

                {/* Degrau: sobe do chão no carregamento (uma vez; sem movimento com "reduzir movimento"). */}
                <div
                  aria-hidden="true"
                  className={`relative ${medal.stepHeight} origin-bottom rounded-t-lg border-t-4 ${medal.tone} bg-dark-surface-container-high/70 motion-safe:animate-podium-rise ${medal.riseDelay} flex items-start justify-start px-4 sm:justify-center sm:px-0`}
                >
                  <span className="font-display font-black leading-none [font-stretch:62%] text-[56px] sm:text-[112px] sm:-mt-1">
                    {index + 1}º
                  </span>
                  {isLeader && (
                    <span className="absolute right-3 top-3 hidden sm:inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 font-body text-label-sm text-white">
                      Líder
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

const AWARD_COPY: Record<TeamAwardId, { title: string; icon: string; format: (value: number) => string }> = {
  vendas: { title: 'Mais vendas', icon: 'handshake', format: (value) => plural(value, 'venda', 'vendas') },
  visitas: { title: 'Mais visitas', icon: 'directions_walk', format: (value) => plural(value, 'visita', 'visitas') },
  conversao: {
    title: 'Melhor conversão visita → venda',
    icon: 'percent',
    format: (value) => formatRate(value),
  },
}

/** Troféus por categoria: uma faixa só, dividida em três, em vez de três cartões iguais. */
export function TeamAwards({ awards }: { awards: TeamAward[] }) {
  return (
    <section
      aria-label="Troféus do período"
      className="grid grid-cols-1 divide-y divide-light-outline-variant/50 rounded-lg border border-light-outline-variant/70 bg-light-surface-container-lowest md:grid-cols-3 md:divide-x md:divide-y-0"
    >
      {awards.map((award) => {
        const copy = AWARD_COPY[award.id]
        return (
          <article key={award.id} className="flex items-start gap-3 p-4">
            <span
              className="material-symbols-outlined icon-filled mt-0.5 shrink-0 text-headline-md text-light-primary"
              aria-hidden="true"
            >
              {copy.icon}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 className="font-body text-label-md text-light-on-surface-variant">{copy.title}</h2>
              {award.winner ? (
                <>
                  <p className="font-headline text-headline-md text-light-on-surface truncate">{award.winner.team.name}</p>
                  <p className="font-mono text-body-md text-light-primary">{copy.format(award.value)}</p>
                </>
              ) : (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {award.id === 'conversao'
                    ? `Nenhuma equipe com ${MIN_VISITS_FOR_CONVERSION_AWARD} visitas ou mais`
                    : 'Ninguém pontuou ainda'}
                </p>
              )}
            </div>
          </article>
        )
      })}
    </section>
  )
}

function rate(value: number | null): string {
  return value === null ? '—' : formatRate(value)
}

const numericCell = 'py-3 px-3 font-mono text-body-md text-right'

/** Classificação: posição, vendas contra a líder e a distância que falta para alcançá-la. */
export function TeamStandings({ rows }: { rows: TeamRankingRow[] }) {
  if (rows.length === 0) return null
  const leaderSales = rows[0].totals.sales

  return (
    <section
      aria-labelledby="classificacao-title"
      className="rounded-lg border border-light-outline-variant/70 bg-light-surface-container-lowest p-5 flex flex-col gap-3"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="classificacao-title" className="font-headline text-title-lg text-light-on-surface">
          Classificação
        </h2>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Soma dos corretores de cada equipe no período. A barra compara as vendas com as da líder.
        </p>
      </div>

      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <thead>
            <tr className="border-b border-light-outline-variant/50 font-body text-label-md text-light-on-surface-variant">
              <th scope="col" className="py-2.5 px-3 font-semibold w-14">Pos.</th>
              <th scope="col" className="py-2.5 px-3 font-semibold">Equipe</th>
              <th scope="col" className="py-2.5 px-3 font-semibold w-56">Vendas</th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right">Visitas</th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right">Leads</th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right">Lead → venda</th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right">Visita → venda</th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right">Distância da líder</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant/30 font-body text-body-md">
            {rows.map((row, index) => {
              const gap = leaderSales - row.totals.sales
              const share = leaderSales > 0 ? (row.totals.sales / leaderSales) * 100 : 0
              const medal = MEDALS[index]
              return (
                <tr key={row.team.id}>
                  <td className="py-3 px-3">
                    <span
                      className={`font-display text-headline-md font-black [font-stretch:62%] ${medal ? medal.tone : 'text-light-on-surface-variant'}`}
                    >
                      {index + 1}º
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-medium text-light-on-surface">{row.team.name}</span>
                    <span className="block font-body text-body-sm text-light-on-surface-variant">
                      {plural(row.activeBrokers, 'corretor ativo', 'corretores ativos')}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 font-mono font-semibold text-light-on-surface text-right">
                        {formatInteger(row.totals.sales)}
                      </span>
                      <span
                        className="h-2 flex-1 overflow-hidden rounded-full bg-light-surface-container-high"
                        role="presentation"
                      >
                        <span
                          className={`block h-full rounded-full ${index === 0 ? 'bg-accent' : 'bg-light-primary'}`}
                          style={{ width: `${share}%` }}
                        />
                      </span>
                    </div>
                  </td>
                  <td className={numericCell}>{formatInteger(row.totals.visits)}</td>
                  <td className={numericCell}>{formatInteger(row.totals.leads)}</td>
                  <td className={numericCell}>{rate(row.leadConversion)}</td>
                  <td className={numericCell}>{rate(row.visitConversion)}</td>
                  <td className="py-3 px-3 text-right font-body text-body-md">
                    {index === 0 ? (
                      <span className="font-semibold text-accent">Líder</span>
                    ) : gap > 0 ? (
                      <span className="text-light-on-surface">
                        faltam {plural(gap, 'venda', 'vendas')}
                      </span>
                    ) : (
                      <span className="text-light-on-surface-variant">empate em vendas</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
