import { addCloudDevice } from '../sync/cloud/cloudDevices'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'
import { getUserById } from '../users'

/** What a device needs to chat through the cloud log with the PC off. */
export interface ChatCloudPass {
  serviceUrl: string
  churchId: string
  deviceId: string
  /** A device token writing as the user; revoked with them. */
  token: string
}

/**
 * A device of `userId` on Church Hub Cloud, for the chat: minted like an
 * invite's, so removing the user (or the device) revokes it.
 */
export async function mintChatCloudPass(
  userId: number,
): Promise<ChatCloudPass> {
  const identity = await getCloudIdentity()
  if (!identity) throw new Error('not_connected')
  const name = getUserById(userId)?.name ?? 'Member'
  const device = await addCloudDevice({ userId, name: `${name} · chat` })
  return {
    serviceUrl: identity.serviceUrl,
    churchId: device.churchId,
    deviceId: device.deviceId,
    token: device.token,
  }
}
