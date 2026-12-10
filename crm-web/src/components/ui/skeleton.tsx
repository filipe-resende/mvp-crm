import type { ReactNode } from 'react'

/*
 * Skeletons de carregamento: reproduzem o formato da tela enquanto os dados chegam, no lugar do spinner.
 * Bloco base = utilitário `skeleton` (index.css), com brilho que respeita "reduzir movimento".
 */

const glassCard =
  'rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/70 shadow-sm'

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton rounded-md ${className}`} />
}

/** Moldura acessível: anuncia o carregamento uma vez e esconde os blocos dos leitores de tela. */
function SkeletonFrame({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}

function repeat(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index)
}

/** Pipeline: colunas do kanban com cabeçalho e cartões. */
export function KanbanSkeleton({ label = 'Carregando pipeline...' }: { label?: string }) {
  return (
    <SkeletonFrame label={label} className="flex gap-4 overflow-hidden pb-4">
      {repeat(4).map((column) => (
        <div
          key={column}
          className="w-80 shrink-0 p-3.5 rounded-lg bg-light-surface-container-low/70 border border-light-outline-variant/60 flex flex-col gap-3"
        >
          <Skeleton className="h-10 -mx-3.5 -mt-3.5 rounded-none rounded-t-lg" />
          {repeat(column % 2 === 0 ? 3 : 2).map((card) => (
            <div
              key={card}
              className="p-3.5 rounded-md bg-light-surface-container-lowest ring-1 ring-light-outline-variant/30 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-7 w-full" />
              <div className="flex gap-1.5">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        </div>
      ))}
    </SkeletonFrame>
  )
}

/** Indicadores (cartões de KPI) seguidos de gráficos: dashboard, relatórios, geração de demanda. */
export function DashboardSkeleton({ label = 'Carregando indicadores...', kpis = 4 }: { label?: string; kpis?: number }) {
  return (
    <SkeletonFrame label={label} className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {repeat(kpis).map((item) => (
          <div key={item} className={`${glassCard} p-4 flex flex-col gap-3`}>
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-8 w-8 rounded-full" />
            </div>
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-3 w-36" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {repeat(2).map((chart) => (
          <div key={chart} className={`${glassCard} p-5 flex flex-col gap-3`}>
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-3 w-64" />
            {repeat(6).map((bar) => (
              <div key={bar} className="flex items-center gap-3">
                <Skeleton className="h-3 w-24 shrink-0" />
                <Skeleton className="h-4" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </SkeletonFrame>
  )
}

/** Tabela/planilha: armazenamento, equipe, relatórios em lista. */
export function TableSkeleton({
  label = 'Carregando...',
  rows = 8,
  columns = 6,
}: {
  label?: string
  rows?: number
  columns?: number
}) {
  return (
    <SkeletonFrame label={label} className={`${glassCard} p-4 flex flex-col gap-3`}>
      <div className="flex flex-wrap gap-3">
        {repeat(3).map((filter) => (
          <Skeleton key={filter} className="h-9 w-48" />
        ))}
      </div>
      <div className="flex flex-col divide-y divide-light-outline-variant/30">
        <div className="grid gap-4 py-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {repeat(columns).map((column) => (
            <Skeleton key={column} className="h-3 w-2/3" />
          ))}
        </div>
        {repeat(rows).map((row) => (
          <div key={row} className="grid gap-4 py-3.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {repeat(columns).map((column) => (
              <Skeleton key={column} className={`h-4 ${column === 0 ? 'w-full' : column % 2 === 0 ? 'w-1/2' : 'w-3/4'}`} />
            ))}
          </div>
        ))}
      </div>
    </SkeletonFrame>
  )
}

/** Grade de cartões: lançamentos, propostas. */
export function CardGridSkeleton({
  label = 'Carregando...',
  cards = 6,
  withCover = false,
}: {
  label?: string
  cards?: number
  withCover?: boolean
}) {
  return (
    <SkeletonFrame label={label} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {repeat(cards).map((card) => (
        <div key={card} className={`${glassCard} overflow-hidden flex flex-col`}>
          {withCover && <Skeleton className="h-40 w-full rounded-none" />}
          <div className="p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <Skeleton className="h-3 w-56" />
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
            <Skeleton className="h-9 w-full" />
          </div>
        </div>
      ))}
    </SkeletonFrame>
  )
}

/** Agenda semanal: cabeçalho dos dias e blocos de compromissos. */
export function AgendaSkeleton({ label = 'Carregando agenda...' }: { label?: string }) {
  return (
    <SkeletonFrame label={label} className={`${glassCard} p-4 flex flex-col gap-3`}>
      <div className="grid grid-cols-7 gap-2">
        {repeat(7).map((day) => (
          <Skeleton key={day} className="h-10" />
        ))}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {repeat(7).map((day) => (
          <div key={day} className="flex flex-col gap-2">
            {repeat(day % 3 === 0 ? 3 : day % 3 === 1 ? 2 : 1).map((slot) => (
              <Skeleton key={slot} className={slot === 0 ? 'h-20' : 'h-14'} />
            ))}
          </div>
        ))}
      </div>
    </SkeletonFrame>
  )
}

/** Lista de itens (fila do dia, histórico). */
export function ListSkeleton({ label = 'Carregando...', items = 5 }: { label?: string; items?: number }) {
  return (
    <SkeletonFrame label={label} className="flex flex-col gap-2.5">
      {repeat(items).map((item) => (
        <div
          key={item}
          className="p-3.5 rounded-md border border-light-outline-variant/40 bg-light-surface-container-lowest flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Skeleton className="h-6 w-16 rounded-full shrink-0" />
            <div className="flex flex-col gap-1.5 flex-1">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
          <div className="hidden sm:flex gap-2">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-28" />
          </div>
        </div>
      ))}
    </SkeletonFrame>
  )
}

/** Formulário em seções: configurações, montador de propostas. */
export function FormSkeleton({ label = 'Carregando...', sections = 2 }: { label?: string; sections?: number }) {
  return (
    <SkeletonFrame label={label} className="flex flex-col gap-4">
      {repeat(sections).map((section) => (
        <div key={section} className={`${glassCard} p-5 flex flex-col gap-4`}>
          <Skeleton className="h-5 w-52" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {repeat(4).map((field) => (
              <div key={field} className="flex flex-col gap-1.5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-10" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </SkeletonFrame>
  )
}
