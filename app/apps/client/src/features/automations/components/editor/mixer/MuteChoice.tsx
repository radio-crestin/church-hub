import { useTranslation } from 'react-i18next'

interface MuteChoiceProps {
  /** Muted (`false`), on (`true`), or left as it is (undefined). */
  value: boolean | undefined
  /** The channel, for a screen reader. */
  name: string
  onChange: (value: boolean | undefined) => void
  testId: string
}

const CHOICES = [
  { id: 'keep', value: undefined },
  { id: 'mute', value: false },
  { id: 'on', value: true },
] as const

/** What an automation does with a channel's mute: leaves it, mutes it or turns it on. */
export function MuteChoice({ value, name, onChange, testId }: MuteChoiceProps) {
  const { t } = useTranslation('automations')
  return (
    <div
      role="group"
      aria-label={t('editor.do.muteLabel', { name })}
      data-testid={testId}
      className="flex shrink-0 rounded-lg bg-field p-0.5"
    >
      {CHOICES.map((choice) => (
        <button
          key={choice.id}
          type="button"
          aria-pressed={value === choice.value}
          onClick={() => onChange(choice.value)}
          data-testid={`${testId}-${choice.id}`}
          className={`h-7 rounded-md px-2 text-xs transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus touch:h-10 touch:px-3 ${
            value === choice.value
              ? 'bg-selected font-medium text-fg'
              : 'text-fg-label hover:text-fg'
          }`}
        >
          {t(`editor.do.${choice.id}`)}
        </button>
      ))}
    </div>
  )
}
