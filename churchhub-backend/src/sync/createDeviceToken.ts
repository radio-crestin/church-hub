import { hashToken } from './hashToken'
import { randomId } from './randomId'

/**
 * A new bearer token (128 random bits, 22 characters, so a join link and
 * its QR code stay short) and the hash the central state keeps of it.
 * Tokens minted before were 256 bits: they work alike.
 */
export async function createDeviceToken(
  secret: string
): Promise<{ token: string; tokenHash: string }> {
  const token = `chs_${randomId(16)}`
  return { token, tokenHash: await hashToken(token, secret) }
}
