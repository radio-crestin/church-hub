import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface BarButtonProps {
  icon: LucideIcon
  /** Its name in the bar. */
  children: ReactNode
  /** What it does now, or why it can't. */
  tooltip: string
  /** Its name for a screen reader, when the one in the bar says too little. */
  label?: string
  /** What a screen reader says after the name. */
  description?: string
  /** On or off, for one that stays pressed. */
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
  testId: string
}

/** A button of the control bar or the mixer's own: its icon and its name, grey while pressed. */
export function BarButton({
  icon: Icon,
  children,
  tooltip,
  label,
  description,
  pressed,
  disabled,
  onClick,
  testId,
}: BarButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-description={description}
      aria-pressed={pressed}
      data-tooltip={tooltip}
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium whitespace-nowrap transition-colors touch:min-h-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${
        pressed
          ? 'bg-selected text-fg'
          : 'text-fg-label enabled:hover:bg-hover enabled:hover:text-fg'
      }`}
    >
      <Icon aria-hidden="true" strokeWidth={1.5} className="h-4 w-4 shrink-0" />
      {children}
    </button>
  )
}
