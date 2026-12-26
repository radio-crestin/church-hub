import { type CloudIdentity, updateCloudIdentity } from './cloudIdentityStore'
import { serviceError, syncServiceRequest } from './syncServiceRequest'
import { saveInBackground } from '../../../db/writeTurns'
import { rotateChatKey } from '../../chat-keys/rotateChatKey'

/**
 * Asks the service where the church is read from now (its path secret
 * rotated after a device was revoked) and who owns it, and keeps both.
 * Returns the read URL. It is also the PC's check-in: a second PC holding
 * the same token is told so here (server_in_use). A path moved since means
 * a device was revoked elsewhere (another PC, an admin's phone, the
 * service): the chat key gets a new generation that device never receives,
 * as when this PC revokes one (which keeps the new path itself).
 */
export async function refreshReadUrl(identity: CloudIdentity): Promise<string> {
  const response = await syncServiceRequest<{
    readUrl: string
    ownerEmail?: string | null
  }>({ serviceUrl: identity.serviceUrl, identity }, 'GET', '/path')
  if (response.status !== 200) throw serviceError(response)
  const { readUrl, ownerEmail = null } = response.body
  if (readUrl !== identity.readUrl || ownerEmail !== identity.ownerEmail) {
    await updateCloudIdentity({
      readUrl,
      ownerEmail,
      ...(readUrl !== identity.readUrl && { headEtag: null }),
    })
    identity.ownerEmail = ownerEmail
    if (readUrl !== identity.readUrl) identity.headEtag = null
    const moved = identity.readUrl !== '' && readUrl !== identity.readUrl
    identity.readUrl = readUrl
    if (moved) await saveInBackground(rotateChatKey)
  }
  return readUrl
}
