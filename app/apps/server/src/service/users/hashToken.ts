import { createHash } from 'node:crypto'

/** A sign-in token as the database keeps it: its SHA-256, in hex. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}
