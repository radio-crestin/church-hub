import { useTranslation } from 'react-i18next'

interface LanAccessUnknownProps {
  /** The computer's operating system (darwin, win32), for where to allow it. */
  platform: string
}

/** Said under a network link while it can't be told if phones may come in. */
export function LanAccessUnknown({ platform }: LanAccessUnknownProps) {
  const { t } = useTranslation('settings')
  const how = platform === 'win32' ? 'windows' : 'macos'
  return (
    <p data-testid="lan-access-unknown" className="text-sm text-fg-label">
      {t(`lanAccess.unknown.${how}`)}
    </p>
  )
}
