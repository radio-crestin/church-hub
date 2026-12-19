interface SegmentedTabsProps<T extends string> {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  optionLabel: (option: T) => string
  testId: string
}

/** A row of tabs in one field, the selected one filled grey (44px tall on a phone). */
export function SegmentedTabs<T extends string>({
  label,
  options,
  value,
  onChange,
  optionLabel,
  testId,
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-field p-1"
    >
      {options.map((option) => (
        <button
          key={option}
          type="button"
          role="tab"
          aria-selected={option === value}
          data-testid={`${testId}-${option}`}
          onClick={() => onChange(option)}
          className={`h-8 shrink-0 rounded-md px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 ${
            option === value
              ? 'bg-selected text-fg'
              : 'text-fg-label hover:text-fg'
          }`}
        >
          {optionLabel(option)}
        </button>
      ))}
    </div>
  )
}
