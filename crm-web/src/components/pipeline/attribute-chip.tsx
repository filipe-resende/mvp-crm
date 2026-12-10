import { useEffect, useRef, useState } from 'react'

export interface AttributeOption<T extends string> {
  value: T
  label: string
  /** Texto de apoio no menu (ex.: o que significa o nível de consciência). */
  hint?: string
  icon?: string
  iconClass?: string
}

interface AttributeChipProps<T extends string> {
  /** Nome do atributo para leitores de tela ("Temperatura", "Consciência"). */
  name: string
  value: T
  options: AttributeOption<T>[]
  chipClass: string
  disabled: boolean
  /** Muda a cada troca do valor: reinicia a animação do selo. */
  changeCount: number
  onChoose: (value: T) => void
}

/** Selo do cartão que troca o valor com um clique (menu com as opções). */
function AttributeChip<T extends string>({
  name,
  value,
  options,
  chipClass,
  disabled,
  changeCount,
  onChoose,
}: AttributeChipProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = options.find((option) => option.value === value)

  // Fecha ao clicar fora ou com Esc.
  useEffect(() => {
    if (!isOpen) return
    function onPointerDown(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) setIsOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen])

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        key={changeCount}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`${name}: ${current?.label ?? value}. Trocar`}
        title={disabled ? (current?.hint ?? current?.label) : `Trocar ${name.toLowerCase()}`}
        onClick={() => setIsOpen((open) => !open)}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-body text-label-sm font-semibold enabled:hover:ring-1 enabled:hover:ring-inset enabled:hover:ring-black/15 disabled:cursor-default ${chipClass} ${
          current?.icon ? 'pl-1.5' : ''
        } ${changeCount > 0 ? 'motion-safe:animate-[attribute-pop_380ms_cubic-bezier(0.2,0.8,0.2,1)]' : ''}`}
      >
        {current?.icon && (
          <span className={`material-symbols-outlined text-body-md ${current.iconClass ?? ''}`} aria-hidden="true">
            {current.icon}
          </span>
        )}
        {current?.label ?? value}
      </button>
      {isOpen && (
        <div
          role="menu"
          aria-label={name}
          className="absolute right-0 top-full mt-1 z-20 min-w-40 p-1 rounded-md bg-light-surface-container-lowest shadow-lg ring-1 ring-light-outline-variant/50 flex flex-col"
        >
          {options.map((option) => {
            const isCurrent = option.value === value
            return (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                aria-checked={isCurrent}
                onClick={() => {
                  setIsOpen(false)
                  if (!isCurrent) onChoose(option.value)
                }}
                className={`flex items-center gap-2 px-2 py-1.5 rounded-sm font-body text-label-md text-left whitespace-nowrap hover:bg-light-surface-container ${
                  isCurrent ? 'font-semibold text-light-on-surface' : 'text-light-on-surface-variant'
                }`}
              >
                {option.icon && (
                  <span
                    className={`material-symbols-outlined text-title-md ${option.iconClass ?? ''}`}
                    aria-hidden="true"
                  >
                    {option.icon}
                  </span>
                )}
                <span>
                  {option.label}
                  {option.hint && <span className="font-normal text-light-on-surface-variant"> {option.hint}</span>}
                </span>
                {isCurrent && (
                  <span
                    className="material-symbols-outlined text-body-md ml-auto text-light-primary"
                    aria-hidden="true"
                  >
                    check
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default AttributeChip
