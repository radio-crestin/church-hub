interface NativeSelectProps<T extends string> {
  id: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  disabled?: boolean
  testId?: string
}

/** A short list to pick one value from, styled like the app's inputs. */
export function NativeSelect<T extends string>({
  id,
  value,
  options,
  onChange,
  disabled,
  testId,
}: NativeSelectProps<T>) {
  return (
    <select
      id={id}
      value={value}
      data-testid={testId}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as T)}
      className="w-full rounded-[10px] bg-field px-3 py-2 max-md:min-h-11 text-base md:text-sm text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:cursor-not-allowed disabled:text-fg-hint"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}
