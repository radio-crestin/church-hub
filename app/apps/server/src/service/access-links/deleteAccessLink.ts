import { readAccessLinks, removeAccessLinks } from './accessLinkStore'
import { saveInBackground } from '../../db/writeTurns'
import { rotateChatKey } from '../chat-keys'
import { revokeCloudDevice } from '../sync/cloud/cloudDevices'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

/**
 * Deletes a link: a cloud one's device is revoked on the service, and a
 * network one's sign-ins stop at their next request; the chat key gets a
 * new generation it never receives. False when there is no such link.
 */
export async function deleteAccessLink(id: string): Promise<boolean> {
  const link = readAccessLinks().find((one) => one.id === id)
  if (!link) return false
  if (link.deviceId && (await getCloudIdentity())) {
    await revokeCloudDevice(link.deviceId)
  }
  await saveInBackground(() => {
    removeAccessLinks([id])
    rotateChatKey()
  })
  return true
}
