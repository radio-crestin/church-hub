import type { LucideIcon } from 'lucide-react'

interface AddWayRowProps {
  icon: LucideIcon
  title: string
  /** What it is for, in one line. */
  description: string
  disabled?: boolean
  onClick: () => void
  testId: string
}

/** One more way to add a mixer. */
export function AddWayRow({
  icon: Icon,
  title,
  description,
  disabled,
  onClick,
  testId,
}: AddWayRowProps) {
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        data-testid={testId}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus disabled:opacity-50"
      >
        <Icon
          size={18}
          strokeWidth={1.5}
          className="shrink-0 text-fg-label"
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-fg">{title}</span>
          <span className="block text-xs text-fg-hint">{description}</span>
        </span>
      </button>
    </li>
  )
}
