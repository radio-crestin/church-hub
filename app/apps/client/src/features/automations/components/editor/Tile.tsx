import { Check, type LucideIcon } from 'lucide-react'

interface TileProps {
  label: string
  /** A quieter second line. */
  hint?: string
  icon?: LucideIcon
  chosen?: boolean
  onClick: () => void
  className?: string
  testId?: string
}

/** One choice among a few, large enough for a thumb. */
export function Tile({
  label,
  hint,
  icon: Icon,
  chosen,
  onClick,
  className = '',
  testId,
}: TileProps) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onClick}
      data-testid={testId}
      className={`flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-fg transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
        chosen
          ? 'bg-selected shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
          : 'bg-field hover:bg-hover'
      } ${className}`}
    >
      {Icon && (
        <Icon
          aria-hidden
          strokeWidth={1.5}
          className="h-[18px] w-[18px] shrink-0 text-fg-label"
        />
      )}
      <span className="min-w-0 break-words">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-xs text-fg-hint">{hint}</span>}
      </span>
      {chosen && (
        <Check
          aria-hidden
          strokeWidth={1.5}
          className="ml-auto h-4 w-4 shrink-0"
        />
      )}
    </button>
  )
}
