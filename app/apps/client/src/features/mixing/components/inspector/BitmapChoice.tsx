interface BitmapChoiceProps {
  value: number
  bits: number
  /** Each bit's name: "DCA 1", "Mute group 3". */
  bitLabel: (bit: number) => string
  label: string
  disabled: boolean
  onChange: (value: number) => void
}

/** A set of numbered switches stored as one number: a strip's DCAs or mute groups. */
export function BitmapChoice({
  value,
  bits,
  bitLabel,
  label,
  disabled,
  onChange,
}: BitmapChoiceProps) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {Array.from({ length: bits }, (_, bit) => {
        const isOn = (value & (1 << bit)) !== 0
        return (
          <button
            key={bit}
            type="button"
            aria-pressed={isOn}
            aria-label={bitLabel(bit + 1)}
            disabled={disabled}
            onClick={() => onChange(value ^ (1 << bit))}
            className={`h-8 min-w-8 rounded-md px-2 text-sm tabular-nums transition-colors pointer-coarse:h-11 pointer-coarse:min-w-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${
              isOn
                ? 'bg-selected text-fg'
                : 'bg-field text-fg-label enabled:hover:text-fg'
            }`}
          >
            {bit + 1}
          </button>
        )
      })}
    </div>
  )
}
