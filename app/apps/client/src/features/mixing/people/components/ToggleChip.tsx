import type { ReactNode } from 'react'

interface ToggleChipProps {
  on: boolean
  disabled?: boolean
  onToggle: () => void
  testId: string
  children: ReactNode
}

/** A chip that is on or off: on is filled grey with an outline; 44px tall on a phone. */
export function ToggleChip({
  on,
  disabled,
  onToggle,
  testId,
  children,
}: ToggleChipProps) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onToggle}
      data-testid={testId}
      className={`h-11 rounded-lg px-3 text-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed md:h-8 ${on ? 'bg-selected text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]' : 'bg-field text-fg-label hover:text-fg'}`}
    >
      {children}
    </button>
  )
}
