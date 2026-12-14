import { useTranslation } from 'react-i18next'

const DAY_MS = 24 * 60 * 60 * 1000

/** The day the messages under it were sent: Today, Yesterday or its date. */
export function ChatDaySeparator({ day }: { day: number }) {
  const { t, i18n } = useTranslation('chat')
  const today = new Date().setHours(0, 0, 0, 0)
  const label =
    day === today
      ? t('today')
      : day === today - DAY_MS
        ? t('yesterday')
        : new Intl.DateTimeFormat(i18n.language, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          }).format(day)
  return (
    <li className="flex items-center gap-3 py-1 text-xs text-fg-hint">
      <span className="h-px flex-1 bg-line" />
      <span className="inline-block first-letter:uppercase">{label}</span>
      <span className="h-px flex-1 bg-line" />
    </li>
  )
}
