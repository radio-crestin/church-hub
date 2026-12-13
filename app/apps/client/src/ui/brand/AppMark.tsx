import { useId } from 'react'

interface AppMarkProps {
  size?: number
  className?: string
}

/** The arch's top pane and its two lower panes; the gaps between them, on the pixel grid, form the cross. */
const WINDOW_PANES =
  'M6.84 11C6.84 8.6 9.11 6.07 12 4.83c2.89 1.24 5.16 3.77 5.16 6.17h-4.66V7.5h-1V11zM6.84 12h4.66v6.91H6.84zm5.66 0h4.66v6.91h-4.66z'

/** The Church Hub mark, Ember Arch: a white church window parted by a cross, on the ember gradient (DESIGN.md, Logo). */
export function AppMark({ size = 24, className = '' }: AppMarkProps) {
  const gradientId = `app-mark-${useId().replace(/[^\w-]/g, '')}`
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-testid="app-mark"
      className={`flex-shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--ch-mark-from)" />
          <stop offset="0.5" stopColor="var(--ch-mark-via)" />
          <stop offset="1" stopColor="var(--ch-mark-to)" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="5.4" fill={`url(#${gradientId})`} />
      <path d={WINDOW_PANES} fill="white" />
    </svg>
  )
}
