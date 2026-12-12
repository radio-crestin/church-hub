interface SelectAllCheckboxProps {
  label: string
  /** Its name for screen readers, when `label` alone is ambiguous. */
  ariaLabel?: string
  /** The events it selects or clears. */
  events: string[]
  selected: string[]
  onChange: (selected: string[]) => void
  testId?: string
}

/** Checked when all of `events` are; half-checked when some are. */
export function SelectAllCheckbox({
  label,
  ariaLabel,
  events,
  selected,
  onChange,
  testId,
}: SelectAllCheckboxProps) {
  const count = events.filter((name) => selected.includes(name)).length
  const all = events.length > 0 && count === events.length
  const toggle = () => {
    const others = selected.filter((name) => !events.includes(name))
    onChange(all ? others : [...others, ...events])
  }

  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-fg md:min-h-8">
      <input
        type="checkbox"
        checked={all}
        ref={(input) => {
          if (input) input.indeterminate = count > 0 && !all
        }}
        onChange={toggle}
        aria-label={ariaLabel}
        className="h-4 w-4 rounded accent-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        data-testid={testId}
      />
      {label}
    </label>
  )
}
