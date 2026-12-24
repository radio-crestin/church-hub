import type { LucideIcon } from 'lucide-react'

interface PlayerButtonProps {
  icon: LucideIcon
  label: string
  onClick: () => void
  /** For a button that turns something on and off. */
  pressed?: boolean
  /** Drawn full, as play and pause are. */
  filled?: boolean
  testId?: string
}

/** A control on the player's own dark bar, the same in both themes. */
export function PlayerButton({
  icon: Icon,
  label,
  onClick,
  pressed,
  filled,
  testId,
}: PlayerButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      data-testid={testId}
      className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white touch:size-11 ${pressed === false ? 'opacity-60' : ''}`}
    >
      <Icon
        size={20}
        strokeWidth={1.75}
        fill={filled ? 'currentColor' : 'none'}
        aria-hidden
      />
    </button>
  )
}
