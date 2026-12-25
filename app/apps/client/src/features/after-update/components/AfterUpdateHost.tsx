import { useCallback, useId } from 'react'

import { useAsksForUsageData } from '~/features/analytics'
import { CloudBackupOffer, useCloudBackupOffer } from '~/features/backup'
import { useWhatsNew, WhatsNewWindow } from '~/features/release-notes'
import { useAfterUpdate } from '../hooks/useAfterUpdate'
import { useOnAir } from '../hooks/useOnAir'

/**
 * The first start after an update, on the church computer: what's new in
 * the version, in one window with the offer of cloud backups to an
 * administrator without them. It opens only on a start with nothing on air,
 * and goes when something starts, until the next start. A version with no
 * highlights leaves the offer alone, in the corner where the app asks its
 * other question, one at a time.
 */
export function AfterUpdateHost() {
  const titleId = useId()
  const { update, isWaiting, close } = useAfterUpdate()
  const isNew = isWaiting('whats-new')
  const { whatsNew, isPending } = useWhatsNew(isNew ? update?.toVersion : null)
  const mayOffer = isWaiting('cloud-backup')
  const { isOnAir, wasOnAir } = useOnAir(whatsNew !== null || mayOffer)

  const closeOffer = useCallback(() => close('cloud-backup'), [close])
  const isOffered = useCloudBackupOffer(
    mayOffer && !isOnAir && !isPending,
    closeOffer,
  )
  const asksForUsageData = useAsksForUsageData()

  if (whatsNew) {
    if (wasOnAir || isOnAir) return null
    return (
      <WhatsNewWindow
        whatsNew={whatsNew}
        onClose={() => close('whats-new', 'cloud-backup')}
      >
        {isOffered && (
          <CloudBackupOffer titleId={titleId} onNotNow={closeOffer} isQuiet />
        )}
      </WhatsNewWindow>
    )
  }
  if (!isOffered || asksForUsageData) return null

  return (
    <section
      aria-labelledby={titleId}
      data-testid="after-update"
      className="fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[60] mx-auto max-w-sm rounded-xl border border-line bg-panel p-4 shadow-popover lg:inset-x-auto lg:top-auto lg:right-4 lg:bottom-4"
    >
      <CloudBackupOffer titleId={titleId} onNotNow={closeOffer} />
    </section>
  )
}
