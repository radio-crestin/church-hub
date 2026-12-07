import { Check, Loader2, type LucideIcon } from 'lucide-react'

interface DataLocationOptionProps {
  icon: LucideIcon
  title: string
  caption: string
  selected: boolean
  /** The choice is being made (the sign-in is open): a spinner shows. */
  busy?: boolean
  disabled: boolean
  onSelect: () => void
  testId: string
}

/** One choice of where the church's data lives: a radio drawn as a card. */
export function DataLocationOption({
  icon: Icon,
  title,
  caption,
  selected,
  busy = false,
  disabled,
  onSelect,
  testId,
}: DataLocationOptionProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-busy={busy}
      disabled={disabled}
      onClick={() => !selected && onSelect()}
      data-testid={testId}
      className={`flex min-h-16 w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-default ${
        selected
          ? 'border-line-strong bg-selected'
          : 'border-line hover:bg-hover disabled:hover:bg-transparent'
      }`}
    >
      <Icon
        strokeWidth={1.5}
        className={`mt-0.5 h-5 w-5 shrink-0 ${selected ? 'text-fg' : 'text-fg-label'}`}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="mt-0.5 block break-words text-xs text-fg-hint">
          {caption}
        </span>
      </span>
      {busy ? (
        <Loader2
          strokeWidth={1.5}
          className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-fg-label"
        />
      ) : (
        <span
          aria-hidden="true"
          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
            selected ? 'border-fg bg-fg text-panel' : 'border-line-strong'
          }`}
        >
          {selected && <Check strokeWidth={2.4} className="h-2.5 w-2.5" />}
        </span>
      )}
    </button>
  )
}
