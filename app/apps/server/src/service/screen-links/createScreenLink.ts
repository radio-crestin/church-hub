import { SCREEN_LINK_PREFIX, SCREEN_LINK_TTL_MS } from './constants'
import { hashScreenLinkToken } from './hashScreenLinkToken'
import { readScreenLinks, writeScreenLinks } from './screenLinkStore'
import { toBase64Url } from './toBase64Url'
import type { ScreenLink } from './types'

/**
 * A new link to `screenId`: its token (128 random bits, so the link stays
 * short), shown once (in the link), and when it expires. Only its hash is
 * kept, returned for the sync service to keep the link's reach by.
 */
export async function createScreenLink(
  screenId: number,
): Promise<ScreenLink & { token: string }> {
  const random = crypto.getRandomValues(new Uint8Array(16))
  const token = `${SCREEN_LINK_PREFIX}${toBase64Url(random)}`
  const createdAt = Date.now()
  const link = {
    id: crypto.randomUUID(),
    screenId,
    createdAt,
    expiresAt: createdAt + SCREEN_LINK_TTL_MS,
  }
  const tokenHash = await hashScreenLinkToken(token)
  writeScreenLinks([...readScreenLinks(), { ...link, tokenHash }])
  return { ...link, tokenHash, token }
}
