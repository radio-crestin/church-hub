import { useId } from 'react'

import { useAsksForUsageData } from '~/features/analytics'
import { CloudBackupOffer, useCloudBackupOffer } from '~/features/backup'
import { useAfterUpdate } from '../hooks/useAfterUpdate'

/**
 * The first start after an update, on the church computer: offers the cloud
 * backups to an administrator without them, in the corner where the app
 * asks its other question, one at a time.
 */
export function AfterUpdateHost() {
  const titleId = useId()
  const { update, close } = useAfterUpdate('cloud-backup')
  const isOffered = useCloudBackupOffer(update !== null, close)
  const asksForUsageData = useAsksForUsageData()
  if (!isOffered || asksForUsageData) return null

  return (
    <section
      aria-labelledby={titleId}
      data-testid="after-update"
      className="fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-[60] mx-auto max-w-sm rounded-xl border border-line bg-panel p-4 shadow-popover lg:inset-x-auto lg:top-auto lg:right-4 lg:bottom-4"
    >
      <CloudBackupOffer titleId={titleId} onNotNow={close} />
    </section>
  )
}
