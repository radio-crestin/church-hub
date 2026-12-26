import { BackupProgressPopUp } from '~/features/backup/progress'
import { NotificationPopUp } from './NotificationPopUp'

/**
 * The corner of every page of the app: a new notification, over the backup
 * under way. It stands on the phone's bottom bars, whichever are there (the
 * music, the live bar, the tabs), so it never takes a tap meant for them, and
 * steps aside with them while the on-screen keyboard shows.
 */
export function NotificationCorner() {
  return (
    <div className="relative shrink-0 [:root[data-keyboard-open]_&]:hidden">
      <div className="absolute right-4 bottom-3 z-[9999] flex w-[26rem] max-w-[calc(100vw-2rem)] flex-col gap-3 md:bottom-20">
        <NotificationPopUp />
        <BackupProgressPopUp />
      </div>
    </div>
  )
}
