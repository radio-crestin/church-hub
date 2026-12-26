import { getCloudIdentity } from './cloudIdentityStore'
import { getOwnerSession } from './ownerSession'
import { readCloudBackupCredential } from '../../backup/cloud/cloudBackupCredential'
import { getSyncConfig } from '../syncConfigStore'

/**
 * What making a link that works from anywhere needs to know: whether this
 * church is on Church Hub Cloud, and whether someone signed in to it on
 * this computer, so nobody is asked to again: as the owner, for an hour, or
 * for its backups (kept over a restart). No account is named.
 */
export async function getCloudConnection(): Promise<{
  connected: boolean
  signedIn: boolean
}> {
  const { transport } = await getSyncConfig()
  const identity = await getCloudIdentity()
  return {
    connected: transport === 'cloud' && identity !== null,
    signedIn:
      getOwnerSession() !== null || readCloudBackupCredential() !== null,
  }
}
