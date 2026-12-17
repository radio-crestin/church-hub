import { chatKeyParam } from './chatKeyParam'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

/**
 * The `ck` value of the pairing QR code that signs a device in as
 * `userId`: the current generation alone, so the code stays easy to scan
 * (the device gets the older ones when it connects). Null for a user who
 * may not hold the keys.
 */
export async function pairingChatKeyParam(
  userId: number,
): Promise<string | null> {
  const churchId = (await getCloudIdentity())?.churchId ?? null
  return chatKeyParam(churchId, userId, true)
}
