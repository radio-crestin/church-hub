import { useCallback } from 'react'

import { CloudBackupOffer, useCloudBackupOffer } from '~/features/backup'
import { useWhatsNew, WhatsNewWindow } from '~/features/release-notes'
import { useAfterUpdate } from '../hooks/useAfterUpdate'
import { useQuietStart } from '../hooks/useQuietStart'

/**
 * The first start after an update, on the church computer, one window after
 * the other: the sign-in to cloud backups, for an administrator without
 * them, then what's new in the version. They open only on a start with
 * nothing on air, and go when something starts, until the next start.
 */
export function AfterUpdateHost() {
  const { update, isWaiting, close } = useAfterUpdate()
  const mayOffer = isWaiting('cloud-backup')
  const { whatsNew } = useWhatsNew(
    isWaiting('whats-new') ? update?.toVersion : null,
  )
  const isQuiet = useQuietStart(mayOffer || whatsNew !== null)

  const closeOffer = useCallback(() => close('cloud-backup'), [close])
  const { isOffered, isPending } = useCloudBackupOffer(
    mayOffer && isQuiet,
    closeOffer,
  )

  if (!isQuiet || isPending) return null
  if (isOffered) return <CloudBackupOffer onNotNow={closeOffer} />
  if (!whatsNew) return null
  return (
    <WhatsNewWindow
      whatsNew={whatsNew}
      // The sign-in's turn is over too: signing out later must not open it.
      onClose={() => close('whats-new', 'cloud-backup')}
    />
  )
}
