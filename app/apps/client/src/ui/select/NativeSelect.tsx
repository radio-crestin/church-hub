import { ChevronDown } from 'lucide-react'

interface NativeSelectProps<T extends string> {
  id: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  disabled?: boolean
  testId?: string
}

/**
 * A short list to pick one value from, the same field as the app's inputs.
 * `appearance-none` matters: WebKit (the macOS desktop app) otherwise draws its
 * own short, unfilled popup button and ignores the height and fill.
 */
export function NativeSelect<T extends string>({
  id,
  value,
  options,
  onChange,
  disabled,
  testId,
}: NativeSelectProps<T>) {
  return (
    <div className="relative w-full">
      <select
        id={id}
        value={value}
        data-testid={testId}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-9 touch:h-11 w-full appearance-none truncate rounded-[10px] border-0 bg-field pl-3 pr-9 text-base md:text-sm text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        size={16}
        strokeWidth={1.75}
        className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-label ${disabled ? 'opacity-50' : ''}`}
      />
    </div>
  )
}
