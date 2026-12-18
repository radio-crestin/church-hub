/** Above every local user id: a cloud sender's stand-in id never matches one. */
const OFFSET = 2 ** 40

/**
 * A number standing for a cloud sender, the same for the same uuid, so
 * the page groups their messages (the PC's ids aren't known with it off).
 * Null for the PC's own app and guests.
 */
export function senderIdOf(senderUuid: string | null): number | null {
  if (!senderUuid) return null
  let hash = 0
  for (const char of senderUuid)
    hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0
  return OFFSET + hash
}
