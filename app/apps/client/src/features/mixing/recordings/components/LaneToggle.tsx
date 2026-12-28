interface LaneToggleProps {
  letter: string
  label: string
  /** What it does, in the tooltip. */
  info: string
  pressed: boolean
  onToggle: () => void
  testId: string
}

/** A lane's M or S: quiet when off, filled in `text` when on (no colour: Mixing keeps colour for meters). */
export function LaneToggle({
  letter,
  label,
  info,
  pressed,
  onToggle,
  testId,
}: LaneToggleProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      data-testid={testId}
      data-tooltip={info}
      onClick={onToggle}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:w-11 ${
        pressed
          ? 'bg-fg text-panel'
          : 'bg-field text-fg-label hover:bg-hover hover:text-fg'
      }`}
    >
      {letter}
    </button>
  )
}
