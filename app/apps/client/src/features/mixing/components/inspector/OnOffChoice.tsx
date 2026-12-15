import { useTranslation } from 'react-i18next'

interface OnOffChoiceProps {
  on: boolean
  label: string
  disabled: boolean
  onChange: (on: boolean) => void
}

/** A setting's mute as two plain choices: On or Muted. */
export function OnOffChoice({
  on,
  label,
  disabled,
  onChange,
}: OnOffChoiceProps) {
  const { t } = useTranslation('mixing')
  const option = (value: boolean) => (
    <button
      type="button"
      aria-pressed={on === value}
      disabled={disabled}
      onClick={() => on !== value && onChange(value)}
      className={`h-8 min-w-16 rounded-md px-2 text-sm transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed ${
        on === value
          ? 'bg-selected text-fg'
          : 'text-fg-label enabled:hover:text-fg'
      }`}
    >
      {t(value ? 'changes.on' : 'changes.muted')}
    </button>
  )
  return (
    <div
      role="group"
      aria-label={label}
      className="flex rounded-lg bg-field p-0.5"
    >
      {option(true)}
      {option(false)}
    </div>
  )
}
