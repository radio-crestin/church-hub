import { getCloudIdentity } from './cloudIdentityStore'
import { isOwnerSessionCaller } from './ownerSession'
import type { RequestContext } from '../../../middleware/types'
import { readCloudBackupCredential } from '../../backup/cloud/cloudBackupCredential'
import { getSyncConfig } from '../syncConfigStore'

/**
 * What making a link that works from anywhere needs to know: whether this
 * church is on Church Hub Cloud, and whether someone signed in to it here,
 * so nobody is asked to again: the caller, for the owner's hour, or this
 * computer, for its backups (kept over a restart). No account is named.
 */
export async function getCloudConnection(
  context: RequestContext | null,
): Promise<{ connected: boolean; signedIn: boolean }> {
  const { transport } = await getSyncConfig()
  const identity = await getCloudIdentity()
  return {
    connected: transport === 'cloud' && identity !== null,
    signedIn:
      isOwnerSessionCaller(context) || readCloudBackupCredential() !== null,
  }
}
