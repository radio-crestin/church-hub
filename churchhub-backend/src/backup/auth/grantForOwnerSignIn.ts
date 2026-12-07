import { SyncError } from '../../sync/SyncError'
import type { Bindings } from '../../types'
import { readBackupSettings } from '../backupSettings'
import { type BackupIdentity, createGrant } from './backupTokens'

/**
 * The cloud backup grant for the Google account an owner sign-in has just
 * verified, so one sign-in opens both cloud sync and cloud backup (the
 * Church Hub Cloud sign-in). Bound to the PC's challenge like a backup
 * sign-in's own grant: it opens a session only with the verifier the PC
 * kept. Null where this backend has no cloud backup configured.
 */
export async function grantForOwnerSignIn(
  env: Bindings,
  account: BackupIdentity,
  challenge: string
): Promise<string | null> {
  let secret: string
  try {
    secret = readBackupSettings(env).secret
  } catch (error) {
    if (error instanceof SyncError && error.code === 'not_configured') return null
    throw error
  }
  return createGrant(account, challenge, secret)
}
