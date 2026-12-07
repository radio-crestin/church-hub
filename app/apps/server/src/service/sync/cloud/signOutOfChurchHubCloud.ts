import { getCloudIdentity } from './cloudIdentityStore'
import { disconnectCloudSync } from './disconnectCloudSync'
import { setOwnerSession } from './ownerSession'
import { readCloudBackupCredential } from '../../backup/cloud/cloudBackupCredential'
import { signOutCloudBackup } from '../../backup/cloud/signOutCloudBackup'

/**
 * Signs this PC out of Church Hub Cloud, everything its Google sign-in
 * opened: cloud backup (its tokens refused, automatic backups off), the
 * owner session, and cloud sync of a church that account owns. The church
 * and the backups stay in the cloud: signing in again brings them back. A
 * guest church, which no Google account opened, keeps syncing. Cloud backup
 * goes first: it is the step that needs the service, so nothing is left
 * half signed out when it can't be reached.
 */
export async function signOutOfChurchHubCloud(): Promise<{
  signedOut: true
}> {
  if (readCloudBackupCredential()) await signOutCloudBackup(false)
  setOwnerSession(null)
  if ((await getCloudIdentity())?.ownerEmail) await disconnectCloudSync()
  return { signedOut: true }
}
