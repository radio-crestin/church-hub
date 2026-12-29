import { createHmac } from 'node:crypto'

import { STUN_HEADER_BYTES } from './constants'

/** MESSAGE-INTEGRITY's own size: its header and a SHA-1. */
const INTEGRITY_BYTES = 24

/**
 * The MESSAGE-INTEGRITY of a message up to it: signed as if it were the last
 * attribute, so the header's length counts it (RFC 8489 §14.5).
 */
export function stunIntegrity(signed: Buffer, password: string): Buffer {
  const copy = Buffer.from(signed)
  copy.writeUInt16BE(signed.length - STUN_HEADER_BYTES + INTEGRITY_BYTES, 2)
  return createHmac('sha1', password).update(copy).digest()
}
