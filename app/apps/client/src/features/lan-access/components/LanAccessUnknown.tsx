import { useTranslation } from 'react-i18next'

import { getServerPort } from '~/config'

/** The text for each system, by the server's name for it. */
const HOW: Record<string, string> = {
  darwin: 'macos',
  win32: 'windows',
  linux: 'linux',
}

interface LanAccessUnknownProps {
  /** The computer's operating system (darwin, win32, linux), for where to allow it. */
  platform: string
}

/** Said under a network link while it can't be told if phones may come in. */
export function LanAccessUnknown({ platform }: LanAccessUnknownProps) {
  const { t } = useTranslation('settings')
  return (
    <p data-testid="lan-access-unknown" className="text-sm text-fg-label">
      {t(`lanAccess.unknown.${HOW[platform] ?? 'linux'}`, {
        port: getServerPort(),
      })}
    </p>
  )
}
