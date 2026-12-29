import type { LucideIcon } from 'lucide-react'

interface SegmentedTabsProps<T extends string> {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  optionLabel: (option: T) => string
  /** Before the name; on a phone in its place. */
  optionIcon?: (option: T) => LucideIcon
  testId: string
  /** `sm`: a small switch in a row of other controls. */
  size?: 'md' | 'sm'
}

/** A row of tabs in one field, the selected one filled grey (44px tall on a phone). */
export function SegmentedTabs<T extends string>({
  label,
  options,
  value,
  onChange,
  optionLabel,
  optionIcon,
  testId,
  size = 'md',
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={`flex w-fit max-w-full overflow-x-auto rounded-lg bg-field scrollbar-none ${size === 'sm' ? 'gap-0.5 p-0.5' : 'gap-1 p-1'}`}
    >
      {options.map((option) => {
        const Icon = optionIcon?.(option)
        return (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={option === value}
            aria-label={Icon && optionLabel(option)}
            data-testid={`${testId}-${option}`}
            onClick={() => onChange(option)}
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-md max-md:min-w-11 font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 ${
              size === 'sm' ? 'h-7 px-2 text-xs' : 'h-8 px-3 text-sm'
            } ${
              option === value
                ? 'bg-selected text-fg'
                : 'text-fg-label hover:text-fg'
            }`}
          >
            {Icon && <Icon size={14} strokeWidth={1.75} aria-hidden />}
            {Icon ? (
              <span className="max-md:sr-only">{optionLabel(option)}</span>
            ) : (
              optionLabel(option)
            )}
          </button>
        )
      })}
    </div>
  )
}
