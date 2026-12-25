import { createPortal } from 'react-dom'

import { BackupProgressPopUp } from '~/features/backup/progress'
import { NotificationPopUp } from './NotificationPopUp'

/**
 * The corner of every page of the app: a new notification, over the backup
 * under way. On the body: the sidebar's own layout must not move or clip it.
 */
export function NotificationCorner() {
  return createPortal(
    <div className="fixed right-4 bottom-20 z-[9999] flex w-[26rem] max-w-[calc(100vw-2rem)] flex-col gap-3">
      <NotificationPopUp />
      <BackupProgressPopUp />
    </div>,
    document.body,
  )
}
