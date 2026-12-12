import { createHash } from 'node:crypto'

/** SHA-256 of an access link's token, base64url. */
export function hashAccessToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url')
}
