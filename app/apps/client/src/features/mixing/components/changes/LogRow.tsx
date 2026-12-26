import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { formatClock } from '../../utils/formatClock'

interface LogRowProps {
  at: number
  /** Tells a snapshot or a marker from a change. */
  icon?: LucideIcon
  children: ReactNode
  /** Its one button, at the end: Undo, or Go back here. */
  action?: ReactNode
  /** Opens or closes what is under it; without it the line is plain text. */
  onToggle?: () => void
  isOpen?: boolean
  /** Its changes set the selected strip: the selection's grey fill. */
  selected?: boolean
  toggleTestId?: string
}

/** One line of the change log: the time, what happened, and its button. */
export function LogRow({
  at,
  icon: Icon,
  children,
  action,
  onToggle,
  isOpen,
  selected,
  toggleTestId,
}: LogRowProps) {
  const { i18n } = useTranslation('mixing')
  const line = (
    <>
      <span className="shrink-0 text-xs tabular-nums text-fg-hint">
        {formatClock(at, i18n.language)}
      </span>
      {Icon && (
        <Icon
          aria-hidden="true"
          strokeWidth={1.5}
          className="h-4 w-4 shrink-0 text-fg-label"
        />
      )}
      <span className="min-w-0 flex-1 break-words py-1.5">{children}</span>
    </>
  )
  const lineClass =
    'flex min-w-0 flex-1 items-center gap-2 self-stretch rounded-md px-1 text-left text-sm text-fg'
  return (
    <div
      className={`-mx-1 flex min-h-10 items-center gap-1 rounded-md max-md:min-h-11 ${selected ? 'bg-selected' : ''}`}
    >
      {onToggle ? (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          data-testid={toggleTestId}
          className={`${lineClass} focus:outline-none focus-visible:ring-1 focus-visible:ring-focus`}
        >
          {line}
        </button>
      ) : (
        <div className={lineClass}>{line}</div>
      )}
      {action}
    </div>
  )
}
