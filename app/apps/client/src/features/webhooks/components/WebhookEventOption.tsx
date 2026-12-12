import { useTranslation } from 'react-i18next'

interface WebhookEventOptionProps {
  name: string
  /** The first of its kind (song, bible…): it starts a new row. */
  startsRow: boolean
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

/** One event to receive: what it means, and its name in the payload. */
export function WebhookEventOption({
  name,
  startsRow,
  checked,
  onCheckedChange,
}: WebhookEventOptionProps) {
  const { t } = useTranslation('webhooks')

  return (
    <label
      className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 transition-colors hover:bg-hover ${startsRow ? 'sm:col-start-1' : ''}`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onCheckedChange(e.target.checked)}
        className="h-4 w-4 shrink-0 rounded accent-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        data-event={name}
      />
      <span className="min-w-0">
        <span className="block text-sm text-fg-body">
          {t(`events.${name}`, { defaultValue: name })}
        </span>
        <code className="block truncate font-mono text-xs text-fg-hint">
          {name}
        </code>
      </span>
    </label>
  )
}
