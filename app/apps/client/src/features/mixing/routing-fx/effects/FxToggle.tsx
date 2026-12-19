interface FxToggleProps {
  name: string
  isOn: boolean
  disabled?: boolean
  onToggle: () => void
  testId: string
}

/** An effect's on/off setting as a button that shows ON or OFF. */
export function FxToggle({
  name,
  isOn,
  disabled,
  onToggle,
  testId,
}: FxToggleProps) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1">
      <span className="max-w-full truncate text-xs text-fg-label">{name}</span>
      <button
        type="button"
        aria-pressed={isOn}
        aria-label={name}
        disabled={disabled}
        onClick={onToggle}
        data-testid={testId}
        className={`h-8 min-w-11 rounded-lg px-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11 ${
          isOn
            ? 'bg-selected text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
            : 'bg-field text-fg-hint hover:bg-hover hover:text-fg-label'
        }`}
      >
        {isOn ? 'ON' : 'OFF'}
      </button>
    </div>
  )
}
