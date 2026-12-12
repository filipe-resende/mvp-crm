import { useRef, useState, type ReactNode } from 'react'
import type { Lead } from '@/types/pipeline'
import { buildWhatsAppUrl } from '@/utils/format'
import {
  brokerLabel,
  budgetLabel,
  EMPTY_CELL,
  formatEntryDate,
  PAGE_SIZE,
  stageBadgeClass,
  temperatureBadgeClass,
  temperatureLabel,
  visiblePages,
  type StorageLookups,
} from '@/utils/lead-storage'
import { toTelHref } from '@/utils/phone'
import {
  activePageButtonClass,
  badgeClass,
  iconButtonClass,
  pageButtonClass,
  panelClass,
  tableScrollClass,
  toolbarButtonClass,
  whatsAppButtonClass,
} from './storage-styles'

const SCROLL_STEP = 280

interface LeadsTableBlockProps {
  /** Nome acessível do bloco (ex.: "Leads da planilha Leads Meta"). */
  label: string
  /** Cabeçalho do bloco (nome da planilha com o X, ou "Outros leads"). */
  header?: ReactNode
  leads: Lead[]
  lookups: StorageLookups
  isBrokerView: boolean
  /** Texto quando o bloco não tem leads. */
  emptyText: string
  onSelect: (lead: Lead) => void
}

/** Um bloco do Armazenamento: cabeçalho, tabela de leads com rolagem lateral e páginas próprias. */
function LeadsTableBlock({ label, header, leads, lookups, isBrokerView, emptyText, onSelect }: LeadsTableBlockProps) {
  const [page, setPage] = useState(1)
  const scrollRef = useRef<HTMLDivElement>(null)

  const pageCount = Math.max(1, Math.ceil(leads.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageStart = (currentPage - 1) * PAGE_SIZE
  const pageLeads = leads.slice(pageStart, pageStart + PAGE_SIZE)
  const columns = isBrokerView ? 11 : 12

  function scrollTable(direction: -1 | 1) {
    scrollRef.current?.scrollBy({ left: direction * SCROLL_STEP, behavior: 'smooth' })
  }

  return (
    <section aria-label={label} className={`${panelClass} bg-light-surface-container-lowest overflow-hidden flex flex-col`}>
      {header}

      <div className="px-4 py-2.5 bg-light-surface-container-low/80 border-b border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-body text-label-lg font-semibold text-light-on-surface tabular-nums">
            {leads.length === 1 ? '1 lead' : `${leads.length} leads`}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-body text-label-sm">
            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">touch_app</span>
            <span>Clique na linha para abrir o Lead Completo</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => scrollTable(-1)} className={toolbarButtonClass}>
            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">chevron_left</span>
            <span>Rolar Esquerda</span>
          </button>
          <button type="button" onClick={() => scrollTable(1)} className={toolbarButtonClass}>
            <span>Rolar Direita</span>
            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">chevron_right</span>
          </button>
        </div>
      </div>

      <div ref={scrollRef} className={tableScrollClass}>
        <table className="w-full text-left border-collapse min-w-[1240px]">
          <thead>
            <tr className="bg-light-surface-container-low/60 border-b border-light-outline-variant/50 font-body text-label-smr text-light-on-surface-variant">
              <th scope="col" className="py-2.5 px-3.5 font-semibold">Nome do Lead</th>
              <th scope="col" className="py-2.5 px-3 font-semibold">Telefone</th>
              <th scope="col" className="py-2.5 px-3 font-semibold">Etapa Atual</th>
              <th scope="col" className="py-2.5 px-3 font-semibold">Temp.</th>
              <th scope="col" className="py-2.5 px-3 font-semibold">NC</th>
              <th scope="col" className="py-2.5 px-3 font-semibold">Orçamento</th>
              <th scope="col" className="py-2.5 px-3 font-semibold">Tipologia</th>
              <th scope="col" className="py-2.5 px-3 font-semibold">Região</th>
              <th scope="col" className="py-2.5 px-3 font-semibold">Origem</th>
              {!isBrokerView && <th scope="col" className="py-2.5 px-3 font-semibold">Corretor</th>}
              <th scope="col" className="py-2.5 px-3 font-semibold">Entrada</th>
              <th scope="col" className="py-2.5 px-3.5 text-right font-semibold">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant/35 font-body text-body-sm text-light-on-surface">
            {pageLeads.length === 0 && (
              <tr>
                <td colSpan={columns} className="py-8 px-4 text-center text-light-on-surface-variant">
                  {emptyText}
                </td>
              </tr>
            )}
            {pageLeads.map((lead) => {
              const typology = lead.typologyId ? lookups.typologyNames.get(lead.typologyId) : undefined
              return (
                <tr
                  key={lead.id}
                  tabIndex={0}
                  onClick={() => onSelect(lead)}
                  onKeyDown={(event) => {
                    if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                      event.preventDefault()
                      onSelect(lead)
                    }
                  }}
                  className="hover:bg-light-surface-variant/30 focus-visible:bg-light-surface-variant/30 focus-visible:outline-none transition-colors cursor-pointer"
                >
                  <td className="py-2.5 px-3.5 font-medium text-light-on-surface max-w-[240px]">
                    <span className="block truncate" title={lead.name}>{lead.name}</span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-mono-sm text-light-on-surface-variant whitespace-nowrap tabular-nums">
                    <a
                      href={toTelHref(lead.primaryPhone)}
                      title="Ligar pelo computador"
                      onClick={(event) => event.stopPropagation()}
                      className="hover:text-light-primary hover:underline underline-offset-2"
                    >
                      {lead.primaryPhone}
                    </a>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className={`${badgeClass} ${stageBadgeClass(lead.stageId)}`}>
                      {lookups.stageNames.get(lead.stageId) ?? lead.stageId}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className={`${badgeClass} ${temperatureBadgeClass(lead.temperature)}`}>
                      {temperatureLabel(lead.temperature)}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-mono-sm text-light-on-surface whitespace-nowrap">{lead.awareness}</td>
                  <td className="py-2.5 px-3 text-light-on-surface-variant whitespace-nowrap">{budgetLabel(lead.budgetRange)}</td>
                  <td className="py-2.5 px-3 text-light-on-surface-variant whitespace-nowrap">{typology ?? EMPTY_CELL}</td>
                  <td className="py-2.5 px-3 text-light-on-surface-variant max-w-[180px]">
                    <span className="block truncate" title={lead.region ?? undefined}>{lead.region ?? EMPTY_CELL}</span>
                  </td>
                  <td className="py-2.5 px-3 text-light-on-surface whitespace-nowrap">
                    {lookups.originNames.get(lead.originId) ?? lead.originId}
                  </td>
                  {!isBrokerView && (
                    <td className="py-2.5 px-3 text-light-on-surface-variant max-w-[200px]">
                      <span className="block truncate">{brokerLabel(lookups, lead.brokerId)}</span>
                    </td>
                  )}
                  <td className="py-2.5 px-3 font-mono text-mono-sm text-light-on-surface-variant whitespace-nowrap tabular-nums">
                    {formatEntryDate(lead.createdAt)}
                  </td>
                  <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Abrir ficha de ${lead.name}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          onSelect(lead)
                        }}
                        className={iconButtonClass}
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">visibility</span>
                      </button>
                      <a
                        href={buildWhatsAppUrl(lead.primaryPhone)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`WhatsApp de ${lead.name}`}
                        onClick={(event) => event.stopPropagation()}
                        className={whatsAppButtonClass}
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">chat</span>
                      </a>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="px-4 py-2.5 bg-light-surface-container-low/60 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-3 font-body text-body-sm text-light-on-surface-variant">
          <span>
            Mostrando {pageStart + 1}–{pageStart + pageLeads.length} de {leads.length} (página {currentPage} de {pageCount}).
          </span>
          <nav aria-label={`Páginas: ${label}`} className="flex items-center gap-1.5 font-mono text-mono-sm">
            <button
              type="button"
              aria-label="Página anterior"
              onClick={() => setPage(currentPage - 1)}
              disabled={currentPage === 1}
              className={pageButtonClass}
            >
              ‹
            </button>
            {visiblePages(currentPage, pageCount).map((number) => (
              <button
                key={number}
                type="button"
                aria-current={number === currentPage ? 'page' : undefined}
                onClick={() => setPage(number)}
                className={number === currentPage ? activePageButtonClass : pageButtonClass}
              >
                {number}
              </button>
            ))}
            <button
              type="button"
              aria-label="Próxima página"
              onClick={() => setPage(currentPage + 1)}
              disabled={currentPage === pageCount}
              className={pageButtonClass}
            >
              ›
            </button>
          </nav>
        </div>
      )}
    </section>
  )
}

export default LeadsTableBlock
