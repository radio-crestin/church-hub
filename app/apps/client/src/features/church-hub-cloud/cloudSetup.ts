import type { SyncStatus } from '~/features/sync'

/**
 * How far this PC is set up with Church Hub Cloud:
 * - `local`: neither cloud sync nor cloud backups, the data only here;
 * - `complete`: an owned church syncing, with cloud backups (when the
 *   backend has them);
 * - `guest`: syncing as a guest church, which nobody owns yet;
 * - `syncOnly`: an owned church syncing, cloud backups off;
 * - `backupOnly`: cloud backups on, cloud sync off.
 */
export type CloudSetup =
  | 'local'
  | 'complete'
  | 'guest'
  | 'syncOnly'
  | 'backupOnly'

interface CloudSetupInput {
  cloud: SyncStatus['cloud']
  backupSignedIn: boolean
  /** False on a backend without cloud backups: none is expected then. */
  backupsAvailable: boolean
}

export function cloudSetupOf({
  cloud,
  backupSignedIn,
  backupsAvailable,
}: CloudSetupInput): CloudSetup {
  if (!cloud) return backupSignedIn ? 'backupOnly' : 'local'
  if (!cloud.ownerEmail) return 'guest'
  if (!backupSignedIn && backupsAvailable) return 'syncOnly'
  return 'complete'
}
