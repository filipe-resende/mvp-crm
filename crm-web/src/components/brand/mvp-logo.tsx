import { useId } from 'react'

/**
 * Logo da MVP BH: círculo azul-marinho com "MVP | BH" em branco. Mesmo desenho do `public/favicon.svg`.
 * Decorativo por padrão; passe `title` quando o logo for o único nome visível.
 */
function MvpLogo({ className = 'w-10 h-10', title }: { className?: string; title?: string }) {
  const gradientId = useId()
  return (
    <svg
      className={`shrink-0 ${className}`}
      viewBox="0 0 100 100"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0" stopColor="#0a1426" />
          <stop offset="1" stopColor="#1a3263" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill={`url(#${gradientId})`} />
      <g fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinejoin="miter">
        <path d="M13.5 57V43l6.5 9.5L26.5 43v14" />
        <path d="M31 43l5.5 14L42 43" />
        <path d="M46 57V43h4.5a3.5 3.5 0 0 1 0 7H46" />
        <path d="M63 43h5.5a3.5 3.5 0 0 1 0 7h-4m4 0a3.5 3.5 0 0 1 0 7H63" />
        <path d="M76 43v14M87 43v14M76 50h11" />
      </g>
      <path d="M59 38v24" stroke="#ffffff" strokeWidth="1" />
    </svg>
  )
}

export default MvpLogo
