interface StageItemButtonProps {
  label: string
  selected: boolean
  /** A quiet line for an empty input: what to add there. */
  hint?: boolean
  onClick: () => void
  testId: string
}

/** One mic or source on a stage row: it opens that one's editor. */
export function StageItemButton({
  label,
  selected,
  hint,
  onClick,
  testId,
}: StageItemButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      data-tooltip={label}
      data-testid={testId}
      className={`min-h-11 max-w-full truncate rounded-lg px-2 text-left text-sm md:min-h-8 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${selected ? 'bg-selected text-fg' : `${hint ? 'text-fg-hint' : 'text-fg-label'} hover:bg-hover hover:text-fg`}`}
    >
      {label}
    </button>
  )
}
