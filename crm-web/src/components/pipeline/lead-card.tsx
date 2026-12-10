import { POOL_STAGE_ID } from '@/utils/roulette'
import { useMemo, useState, type DragEvent } from 'react'
import type { Broker, IncomeRange, Lead, Origin, Stage, Typology } from '@/types/pipeline'
import { buildWhatsAppUrl, formatDateTime } from '@/utils/format'
import { OFFER_TIMEOUT_MS } from '@/services/new-leads.service'
import { getAccess } from '@/services/session.service'
import { toTelHref } from '@/utils/phone'
import { brokerDisplayName } from '@/utils/proposal'
import { parseMoveNotes, type MoveNote } from '@/utils/lead-notes'
import { LOST_STAGE_ID } from './broker-stages'
import { incomeToneClasses, temperatureConfig } from './pipeline-styles'
import AttributeChip from './attribute-chip'
import { AWARENESS_INFO, draggedAttribute, TEMPERATURES, type LeadAttribute } from './lead-attribute-drag'
import { AWARENESS_LEVELS } from './pipeline-filters'

const TEMPERATURE_OPTIONS = TEMPERATURES.map((value) => {
  const config = temperatureConfig[value]
  return {
    value,
    label: config.label,
    icon: config.icon,
    iconClass: `${config.chipIcon}${config.chipIconFilled ? ' icon-filled' : ''}`,
  }
})

const AWARENESS_OPTIONS = AWARENESS_LEVELS.map((value) => ({ value, label: value, hint: AWARENESS_INFO[value].label }))

export const LEAD_DRAG_TYPE = 'application/x-jpaiva-lead'

/** Hora em que a oferta da roleta vence (1 min depois de feita). */
function offerDeadline(offeredAt: string): string {
  return new Date(new Date(offeredAt).getTime() + OFFER_TIMEOUT_MS).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

interface LeadCardProps {
  lead: Lead
  stages: Stage[]
  broker: Broker | undefined
  /** Corretor a quem a roleta ofereceu o lead (ainda sem iniciar o atendimento). */
  offeredTo?: Broker | undefined
  origin: Origin | undefined
  incomeRange: IncomeRange | undefined
  /** Tipologia de interesse: aparece como selo na visão do corretor. */
  typology?: Typology | undefined
  isBusy: boolean
  onMove: (lead: Lead, toStageId: string) => void
  onDelete: (lead: Lead) => void
  onSchedule: (lead: Lead) => void
  /** Troca a temperatura ou o nível de consciência (selo do cartão ou arrastado e solto no cartão). */
  onChangeAttribute: (lead: Lead, attribute: LeadAttribute) => void
  /** "Lead": abre a ficha com todos os dados do lead. */
  onOpenDetails: (lead: Lead) => void
  /** Lead do histórico de "Lead Recebido": "Iniciar" o torna do corretor. */
  onStartAttendance?: (lead: Lead) => void
  /** Abre o modal de encaminhamento (na página). */
  onForward: (lead: Lead) => void
  /**
   * Visão do corretor ("Meu Pipeline"): mesmos botões da gerência, sem o corretor no cartão; Encaminhar vai só para a
   * equipe dele.
   */
  isBrokerView?: boolean
  /** Lead que o corretor já encaminhou: só consulta (WhatsApp e Lead), mostrando com quem está. */
  isReadOnly?: boolean
}

// Ações principais (contato e encaminhamento) com fundo; as de apoio só com texto, para não pesar a coluna.
const primaryActionClass =
  'inline-flex items-center justify-center gap-1.5 h-9 px-2 rounded-sm font-body text-label-md font-semibold transition-colors duration-150 ease-out disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-light-primary'
const quietActionClass =
  'inline-flex flex-col items-center gap-0.5 py-1 rounded-sm font-body text-label-sm text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface transition-colors duration-150 ease-out disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-light-primary'

/** "09/12/2026 14:35" (sem a hora nas observações antigas). */
function noteDateTime(note: MoveNote): string {
  return note.time ? `${note.date} ${note.time}` : note.date
}

function MoveNoteItem({ note }: { note: MoveNote }) {
  return (
    <li
      title={`Movido de ${note.from} para ${note.to}`}
      className="font-body text-body-sm text-light-on-surface whitespace-pre-line break-words"
    >
      {note.text ? (
        <>
          <span className="font-semibold text-light-primary tabular-nums">
            {note.to} {noteDateTime(note)}:
          </span>{' '}
          {note.text}
        </>
      ) : (
        <span className="font-semibold text-light-primary tabular-nums">
          Movido para: {note.to} {noteDateTime(note)}
        </span>
      )}
    </li>
  )
}

/** Observações escritas ao mover o lead de etapa: a mais recente aberta, as anteriores sob "Ver todas". */
function MoveNotes({ notes }: { notes: MoveNote[] }) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [latest, ...older] = notes
  if (!latest) return null
  return (
    <section
      aria-label="Observações das mudanças de etapa"
      className="flex flex-col gap-2 pl-2.5 border-l-2 border-light-primary/35"
    >
      <ul className="flex flex-col gap-1.5">
        <MoveNoteItem note={latest} />
        {isExpanded && older.map((note, index) => <MoveNoteItem key={index} note={note} />)}
      </ul>
      {older.length > 0 && (
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((value) => !value)}
          className="self-start font-body text-label-sm text-light-primary hover:underline underline-offset-2"
        >
          {isExpanded ? 'Mostrar só a última' : `Ver todas (${notes.length})`}
        </button>
      )}
    </section>
  )
}

function LeadCard({
  lead,
  stages,
  broker,
  offeredTo,
  origin,
  incomeRange,
  typology,
  isBusy,
  onMove,
  onDelete,
  onSchedule,
  onOpenDetails,
  onStartAttendance,
  onChangeAttribute,
  onForward,
  isBrokerView = false,
  isReadOnly = false,
}: LeadCardProps) {
  const [isMoving, setIsMoving] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  // Sem corretor, o lead não sai da coluna Encaminhar.
  const isLockedInPool = lead.stageId === POOL_STAGE_ID && !lead.brokerId
  const temperature = temperatureConfig[lead.temperature]
  const incomeTone = incomeToneClasses[incomeRange?.tone ?? 'neutral']
  const brokerLabel = broker?.shortName ?? 'Sem corretor'
  const brokerFullName = broker ? brokerDisplayName(broker.name) : 'Sem corretor'
  const moveNotes = useMemo(() => parseMoveNotes(lead.notes), [lead.notes])
  /** Temperatura ou consciência sendo arrastada sobre o cartão (destaca o cartão). */
  const [attributeOver, setAttributeOver] = useState<LeadAttribute | null>(null)
  // Valor mudou: anima a borda e o selo (a contagem é a chave que reinicia a animação a cada troca).
  const [seen, setSeen] = useState({ temperature: lead.temperature, awareness: lead.awareness })
  const [temperatureChanges, setTemperatureChanges] = useState(0)
  const [awarenessChanges, setAwarenessChanges] = useState(0)
  if (seen.temperature !== lead.temperature || seen.awareness !== lead.awareness) {
    if (seen.temperature !== lead.temperature) setTemperatureChanges((count) => count + 1)
    if (seen.awareness !== lead.awareness) setAwarenessChanges((count) => count + 1)
    setSeen({ temperature: lead.temperature, awareness: lead.awareness })
  }
  const canEditAttributes = !isReadOnly && !isBusy

  function changeAttribute(attribute: LeadAttribute) {
    const current = attribute.kind === 'temperature' ? lead.temperature : lead.awareness
    if (attribute.value !== current) onChangeAttribute(lead, attribute)
  }

  function handleAttributeDragOver(event: DragEvent<HTMLElement>) {
    const dragged = canEditAttributes ? draggedAttribute(event.dataTransfer.types) : null
    if (!dragged) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'copy'
    if (attributeOver?.kind !== dragged.kind || attributeOver.value !== dragged.value) setAttributeOver(dragged)
  }

  function handleAttributeDrop(event: DragEvent<HTMLElement>) {
    const dragged = draggedAttribute(event.dataTransfer.types)
    setAttributeOver(null)
    if (!dragged || !canEditAttributes) return
    event.preventDefault()
    event.stopPropagation()
    changeAttribute(dragged)
  }

  function handleDragStart(event: DragEvent<HTMLElement>) {
    event.dataTransfer.setData(LEAD_DRAG_TYPE, lead.id)
    event.dataTransfer.effectAllowed = 'move'
    // Depois do quadro atual: a imagem que o navegador arrasta é capturada antes de o cartão ficar translúcido.
    requestAnimationFrame(() => setIsDragging(true))
  }

  // Quem está com o lead (gerência): corretor, oferta aberta da roleta ou ninguém.
  const isOffered = !broker && Boolean(lead.offeredToBrokerId)
  // Visão do corretor: oferta aberta é dele, ou já venceu (talvez oferecida a outro).
  const isOfferedToMe = Boolean(lead.offeredToBrokerId) && lead.offeredToBrokerId === getAccess()?.brokerId
  const owner =
    isReadOnly && !broker ? (
      <span
        title="A roleta ofereceu este lead a você. Ele só passa a ser seu quando você inicia o atendimento."
        className="inline-flex items-center gap-1 min-w-0 text-on-warning-container font-semibold"
      >
        <span className="material-symbols-outlined text-body-md icon-filled shrink-0 text-warning" aria-hidden="true">
          {isOfferedToMe ? 'hourglass_top' : 'history'}
        </span>
        <span className="truncate">
          {isOfferedToMe && lead.offeredAt ? `Oferecido até ${offerDeadline(lead.offeredAt)}` : 'Recebido pela roleta'}
        </span>
      </span>
    ) : isReadOnly ? (
      <span className="inline-flex items-center gap-1 min-w-0" title={broker?.name}>
        <span className="material-symbols-outlined text-body-md icon-filled shrink-0" aria-hidden="true">
          person
        </span>
        <span className="truncate">Com {brokerLabel}</span>
      </span>
    ) : isBrokerView ? null : isOffered ? (
      <span
        title="A roleta ofereceu o lead: ele passa a ser do corretor quando o atendimento começa. Sem início em 1 min, vai para o próximo."
        className="inline-flex items-center gap-1 min-w-0 text-on-warning-container font-semibold"
      >
        <span className="material-symbols-outlined text-body-md icon-filled shrink-0 text-warning" aria-hidden="true">
          hourglass_top
        </span>
        <span className="truncate">
          Oferecido a {offeredTo?.shortName ?? 'corretor'}
          {lead.offeredAt && ` até ${offerDeadline(lead.offeredAt)}`}
        </span>
      </span>
    ) : (
      <span
        title={broker ? brokerFullName : 'Lead ainda sem corretor'}
        className={`inline-flex items-center gap-1 min-w-0 ${broker ? 'text-light-on-surface font-semibold' : ''}`}
      >
        <span className="material-symbols-outlined text-body-md icon-filled shrink-0" aria-hidden="true">
          {broker ? 'person' : 'person_off'}
        </span>
        <span className="truncate">{broker ? brokerLabel : 'Sem corretor'}</span>
      </span>
    )

  return (
    <article
      draggable={!isBusy && !isReadOnly}
      onDragStart={handleDragStart}
      onDragEnd={() => setIsDragging(false)}
      onDragOver={handleAttributeDragOver}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setAttributeOver(null)
      }}
      onDrop={handleAttributeDrop}
      data-lead-id={lead.id}
      aria-busy={isBusy}
      className={`relative shrink-0 pl-4 pr-3.5 pt-3 pb-2.5 rounded-md bg-light-surface-container-lowest ring-1 ring-light-outline-variant/40 shadow-sm flex flex-col gap-2.5 transition-[opacity,transform,box-shadow] duration-200 ease-out motion-reduce:transition-none ${
        isDragging
          ? 'opacity-40 scale-[0.97] shadow-none'
          : isBusy
            ? 'opacity-60'
            : isReadOnly
              ? ''
              : 'cursor-grab active:cursor-grabbing hover:shadow-md'
      } ${
        attributeOver
          ? `ring-2 scale-[1.02] shadow-md ${
              attributeOver.kind === 'temperature'
                ? temperatureConfig[attributeOver.value].chipRing
                : 'ring-light-primary'
            }`
          : ''
      }`}
    >
      {/* Temperatura na borda: a coluna se lê de relance (vermelho quente, âmbar morno, azul frio). */}
      <span
        key={`spine-${temperatureChanges}`}
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1 rounded-l-md pointer-events-none ${temperature.spine} ${
          temperatureChanges > 0 ? 'motion-safe:animate-[temperature-sweep_700ms_cubic-bezier(0.2,0.8,0.2,1)]' : ''
        }`}
      />

      <div className="flex items-start justify-between gap-2">
        <h3
          title={lead.name}
          className="font-body text-title-md font-semibold leading-snug [font-stretch:88%] text-ink line-clamp-2 break-words min-w-0"
        >
          {lead.name}
        </h3>
        <AttributeChip
          name="Temperatura"
          value={lead.temperature}
          options={TEMPERATURE_OPTIONS}
          chipClass={temperature.chip}
          disabled={!canEditAttributes}
          changeCount={temperatureChanges}
          onChoose={(value) => changeAttribute({ kind: 'temperature', value })}
        />
      </div>

      <div className="flex flex-col gap-0.5 font-body tabular-nums">
        <a
          href={toTelHref(lead.primaryPhone)}
          title="Ligar pelo computador"
          className="self-start inline-flex items-center gap-1.5 text-body-md font-medium text-light-on-surface hover:text-light-primary hover:underline underline-offset-2"
        >
          <span className="material-symbols-outlined text-body-md text-light-primary icon-filled" aria-hidden="true">
            call
          </span>
          {lead.primaryPhone}
        </a>
        {lead.secondaryPhone && (
          <a
            href={toTelHref(lead.secondaryPhone)}
            title="Ligar pelo computador (telefone secundário)"
            className="self-start inline-flex items-center gap-1.5 text-body-sm text-light-on-surface-variant hover:text-light-primary hover:underline underline-offset-2"
          >
            <span className="material-symbols-outlined text-body-md opacity-60" aria-hidden="true">
              call
            </span>
            {lead.secondaryPhone}
          </a>
        )}
      </div>

      {incomeRange && (
        <div
          className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded-sm tabular-nums ${incomeTone.container}`}
        >
          <span className="inline-flex items-center gap-1.5 font-body text-label-sm">
            <span
              className={`material-symbols-outlined text-body-md icon-filled ${incomeTone.icon}`}
              aria-hidden="true"
            >
              payments
            </span>
            Renda
          </span>
          <span className="font-body text-body-sm font-bold">{incomeRange.shortLabel}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1">
        <span className="px-2 py-0.5 rounded-sm bg-light-surface-container text-light-on-surface-variant font-body text-label-sm">
          {origin?.name ?? 'Origem não informada'}
        </span>
        {lead.referredBy && (
          <span className="px-2 py-0.5 rounded-sm bg-accent/10 text-light-secondary font-body text-label-sm">
            Indicado por {lead.referredBy}
          </span>
        )}
        {isBrokerView && typology && (
          <span className="px-2 py-0.5 rounded-sm bg-light-surface-variant text-light-primary font-body text-label-sm">
            {typology.name}
          </span>
        )}
        <AttributeChip
          name="Consciência"
          value={lead.awareness}
          options={AWARENESS_OPTIONS}
          chipClass={AWARENESS_INFO[lead.awareness].chip}
          disabled={!canEditAttributes}
          changeCount={awarenessChanges}
          onChoose={(value) => changeAttribute({ kind: 'awareness', value })}
        />
        {isBrokerView && !isReadOnly && lead.stageId === LOST_STAGE_ID && (
          <span className="px-2 py-0.5 rounded-sm bg-light-surface-variant text-light-primary font-body text-label-sm">
            Encaminhar para outro corretor
          </span>
        )}
      </div>

      <MoveNotes notes={moveNotes} />

      <div className="flex items-center justify-between gap-2 font-body text-label-sm text-light-on-surface-variant">
        {owner ?? <span />}
        <time dateTime={lead.createdAt} title="Entrada no CRM" className="tabular-nums shrink-0">
          {formatDateTime(lead.createdAt)}
        </time>
      </div>

      <div className="flex flex-col gap-1.5 pt-2 border-t border-light-outline-variant/50">
        <div className="grid grid-cols-2 gap-1.5">
          <a
            href={buildWhatsAppUrl(lead.primaryPhone)}
            target="_blank"
            rel="noreferrer"
            className={`${primaryActionClass} bg-success-container text-on-success-container hover:bg-success hover:text-on-success`}
          >
            <span className="material-symbols-outlined text-title-md icon-filled shrink-0" aria-hidden="true">
              chat
            </span>
            WhatsApp
          </a>
          {onStartAttendance ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onStartAttendance(lead)}
              className={`${primaryActionClass} bg-light-primary text-light-on-primary hover:opacity-90 disabled:opacity-60`}
            >
              <span className="material-symbols-outlined text-title-md icon-filled shrink-0" aria-hidden="true">
                play_arrow
              </span>
              {isBusy ? 'Iniciando…' : 'Iniciar'}
            </button>
          ) : isReadOnly ? (
            <button
              type="button"
              onClick={() => onOpenDetails(lead)}
              aria-haspopup="dialog"
              className={`${primaryActionClass} bg-light-surface-container text-light-on-surface hover:bg-light-surface-container-high`}
            >
              <span
                className="material-symbols-outlined text-title-md text-light-primary icon-filled shrink-0"
                aria-hidden="true"
              >
                visibility
              </span>
              Ver lead
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              aria-haspopup="dialog"
              onClick={() => onForward(lead)}
              className={`${primaryActionClass} bg-light-surface-variant text-light-primary hover:bg-light-primary hover:text-light-on-primary`}
            >
              <span className="material-symbols-outlined text-title-md icon-filled shrink-0" aria-hidden="true">
                send
              </span>
              Encaminhar
            </button>
          )}
        </div>

        {onStartAttendance && (
          <button
            type="button"
            onClick={() => onOpenDetails(lead)}
            aria-haspopup="dialog"
            className="self-center inline-flex items-center gap-1 px-2 py-1 rounded-md font-body text-label-sm text-light-primary hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-body-md icon-filled" aria-hidden="true">
              visibility
            </span>
            Ver lead
          </button>
        )}

        {!isReadOnly && (
          <div className="grid grid-cols-5">
            <button type="button" disabled={isBusy} onClick={() => onSchedule(lead)} className={quietActionClass}>
              <span
                className="material-symbols-outlined text-title-md text-light-primary icon-filled"
                aria-hidden="true"
              >
                calendar_add_on
              </span>
              Agendar
            </button>
            {/* Retornar = ligar para o lead (no computador, pelo Vincular ao Celular). */}
            <a
              href={toTelHref(lead.primaryPhone)}
              title={`Ligar para ${lead.primaryPhone}`}
              aria-label={`Retornar: ligar para ${lead.name}`}
              className={quietActionClass}
            >
              <span className="material-symbols-outlined text-title-md text-warning icon-filled" aria-hidden="true">
                phone_callback
              </span>
              Retornar
            </a>
            <button
              type="button"
              disabled={isBusy}
              aria-expanded={isMoving}
              onClick={() => setIsMoving((moving) => !moving)}
              className={quietActionClass}
            >
              <span
                className="material-symbols-outlined text-title-md text-light-primary icon-filled"
                aria-hidden="true"
              >
                drive_file_move
              </span>
              Mover
            </button>
            <button
              type="button"
              onClick={() => onOpenDetails(lead)}
              aria-haspopup="dialog"
              className={quietActionClass}
            >
              <span
                className="material-symbols-outlined text-title-md text-light-primary icon-filled"
                aria-hidden="true"
              >
                visibility
              </span>
              Lead
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onDelete(lead)}
              className={`${quietActionClass} text-light-error hover:bg-light-error-container/70 hover:text-light-on-error-container`}
            >
              <span className="material-symbols-outlined text-title-md icon-filled" aria-hidden="true">
                delete
              </span>
              Excluir
            </button>
          </div>
        )}
      </div>

      {isMoving && (
        <label className="flex flex-col gap-1">
          <span className="font-body text-label-sm text-light-on-surface-variant">Mover para a etapa</span>
          <select
            autoFocus
            value={lead.stageId}
            onChange={(event) => {
              setIsMoving(false)
              onMove(lead, event.target.value)
            }}
            className="w-full rounded-md border-light-outline-variant/60 bg-light-surface-container-lowest text-body-sm font-body text-light-on-surface focus:border-light-primary focus:ring-light-primary"
          >
            {stages.map((stage) => (
              <option key={stage.id} value={stage.id} disabled={isLockedInPool && stage.id !== lead.stageId}>
                {stage.order}. {stage.name}
              </option>
            ))}
          </select>
          {isLockedInPool && (
            <span className="font-body text-label-sm text-light-on-surface-variant">
              Encaminhe para um corretor antes de mover o lead.
            </span>
          )}
        </label>
      )}
    </article>
  )
}

export default LeadCard
