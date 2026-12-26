import type { BackupJob } from './types'
import { saveInBackground } from '../../../db/writeTurns'
import { createLogger } from '../../../utils/logger'
import {
  deleteNotificationsWithPrefix,
  listNotifications,
  upsertNotification,
} from '../../notifications'

const logger = createLogger('backup')

/**
 * Puts how a backup or a restore ended in the notifications, in place of
 * the last one of its kind and target, so the list holds each one's latest.
 * A scheduled backup that went well goes in as read, so nothing pops up.
 * One that fails again for the same reason (it is tried every 15 minutes,
 * for hours when the church's internet is down) leaves the first notice.
 */
export async function recordBackupOutcome(job: BackupJob): Promise<void> {
  const { kind, target, scheduled, status } = job
  const { error, errorDetails, audioFailed } = job
  const prefix = `backup:${kind}:${target}:`
  try {
    const last = listNotifications().find(({ id }) => id.startsWith(prefix))
      ?.data as Partial<BackupJob> | undefined
    const toldAlready =
      scheduled &&
      status === 'failed' &&
      last?.status === 'failed' &&
      last.error === error
    if (toldAlready) return
    await saveInBackground(() => {
      deleteNotificationsWithPrefix(prefix)
      upsertNotification({
        id: `${prefix}${job.startedAt}`,
        kind: 'backup',
        data: {
          kind,
          target,
          scheduled,
          status,
          error,
          errorDetails,
          audioFailed,
        },
        read: scheduled && status === 'done' && !audioFailed,
      })
    })
  } catch (failure) {
    // The backup stands (or failed) whatever the list says.
    logger.error(`Could not record how the backup ended: ${String(failure)}`)
  }
}
