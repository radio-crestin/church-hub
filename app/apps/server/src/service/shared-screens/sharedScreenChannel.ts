import { createHash } from 'node:crypto'

/**
 * The channel a publish key opens on the relay: "v1" + base64url(SHA-256 of
 * the key), as the relay works it out (churchhub-backend sharedScreens).
 * It is the public part: the viewers' link holds it, never the key.
 */
export const sharedScreenChannel = (publishKey: string) =>
  `v1${createHash('sha256').update(publishKey).digest('base64url')}`
