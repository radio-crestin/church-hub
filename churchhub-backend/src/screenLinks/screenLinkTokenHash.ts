import { bytesToBase64url } from '../sync/owner/base64url'

/**
 * SHA-256 (base64url) of a screen link's token, as the app that made it
 * keeps it (app/apps/server … hashScreenLinkToken.ts).
 */
export async function screenLinkTokenHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return bytesToBase64url(new Uint8Array(digest))
}
