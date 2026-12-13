import { ChevronRight, type LucideIcon } from 'lucide-react'

interface StartChoiceProps {
  icon: LucideIcon
  title: string
  hint: string
  onClick: () => void
  testId: string
}

/** One way to start, on the phone's first screen: what it is, and what it gives. */
export function StartChoice({
  icon: Icon,
  title,
  hint,
  onClick,
  testId,
}: StartChoiceProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-line bg-panel px-3 py-3 text-left transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
    >
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-field"
      >
        <Icon strokeWidth={1.5} className="h-[18px] w-[18px] text-fg-label" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="block text-xs text-fg-hint">{hint}</span>
      </span>
      <ChevronRight
        aria-hidden="true"
        strokeWidth={1.5}
        className="h-4 w-4 shrink-0 text-fg-label"
      />
    </button>
  )
}
