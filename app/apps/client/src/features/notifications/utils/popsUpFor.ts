import type { BackupOutcome } from '~/features/backup/progress/service/backupJob'
import type { AppNotification } from '../service/notificationsApi'

/** Older news never pops up (a screen opened after days away, say). */
const RECENT_MS = 24 * 60 * 60 * 1000
/** A backup that went well is news only as it ends, not on a screen opened later. */
const JUST_ENDED_MS = 60 * 1000

/** How long after it a notification still pops up on a screen new to it. */
export function popsUpFor({ kind, data }: AppNotification): number {
  if (kind !== 'backup') return RECENT_MS
  const { status, audioFailed } = data as BackupOutcome
  return status === 'done' && !audioFailed ? JUST_ENDED_MS : RECENT_MS
}
