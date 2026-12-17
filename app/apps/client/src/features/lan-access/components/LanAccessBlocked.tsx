import { useTranslation } from 'react-i18next'

interface LanAccessBlockedProps {
  /** The computer's operating system (darwin, win32), for where to allow it. */
  platform: string
  /** A link that works from anywhere is offered too. */
  anywhere?: boolean
}

/** Said over a network link while the operating system keeps phones out. */
export function LanAccessBlocked({
  platform,
  anywhere,
}: LanAccessBlockedProps) {
  const { t } = useTranslation('settings')
  const how = platform === 'win32' ? 'windows' : 'macos'
  return (
    <div
      role="alert"
      data-testid="lan-access-blocked"
      className="flex flex-col gap-1 rounded-lg border border-line bg-field p-3 text-sm"
    >
      <p className="font-medium text-fg">{t('lanAccess.blocked.title')}</p>
      <p className="text-fg-label">{t(`lanAccess.blocked.${how}`)}</p>
      {anywhere && (
        <p className="text-fg-label">{t('lanAccess.blocked.anywhere')}</p>
      )}
    </div>
  )
}
