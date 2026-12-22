import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { createLogger } from '~/utils/logger'
import { LanAccessBlocked } from './LanAccessBlocked'
import { LanAccessUnknown } from './LanAccessUnknown'
import { useLanAccess } from '../hooks/useLanAccess'

const logger = createLogger('lan-access')

interface LanLinkGateProps {
  /** The link or QR code that devices on the church network open. */
  children: ReactNode
  /** Off: the children show as they are (the link isn't a network one). */
  active?: boolean
  /** A link that works from anywhere is offered too (said when blocked). */
  anywhere?: boolean
}

/**
 * Shows a link for the church network only once that network may reach
 * this computer. The first time, one line says why and a button lets it in:
 * that is when the operating system asks to "find devices on your local
 * network" (T-286), never at launch. Blocked, it says how to allow it;
 * when that can't be told, what to check if a phone doesn't get in.
 */
export function LanLinkGate({
  children,
  active = true,
  anywhere,
}: LanLinkGateProps) {
  const { t } = useTranslation('settings')
  const { lanAccess, isPending, turnOn, isTurningOn } = useLanAccess()
  if (!active) return children
  if (isPending) return null
  // Not known (no permission to ask): the link as it is.
  if (!lanAccess) return children
  if (!lanAccess.on) {
    return (
      <div
        data-testid="lan-access-off"
        className="flex flex-col items-start gap-3 rounded-lg border border-line bg-field p-3"
      >
        <p className="text-sm text-fg-label">{t('lanAccess.why')}</p>
        <Button
          size="sm"
          onClick={() =>
            turnOn().catch((error) =>
              logger.error('LAN access not turned on', error),
            )
          }
          disabled={isTurningOn}
          data-testid="lan-access-allow"
        >
          {t('lanAccess.allow')}
        </Button>
      </div>
    )
  }
  if (lanAccess.blocked === false) return children
  if (lanAccess.blocked === null) {
    return (
      <div className="flex flex-col gap-4">
        {children}
        <LanAccessUnknown platform={lanAccess.platform} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <LanAccessBlocked platform={lanAccess.platform} anywhere={anywhere} />
      {children}
    </div>
  )
}
