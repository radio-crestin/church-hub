import {
  STUN_COOKIE,
  STUN_HEADER_BYTES,
  STUN_MESSAGE_INTEGRITY,
} from './constants'
import { stunIntegrity } from './stunIntegrity'

export interface StunMessage {
  type: number
  transactionId: Buffer
  attributes: Map<number, Buffer>
  /** Whether whoever sent it knows this password (MESSAGE-INTEGRITY). */
  isSignedWith(password: string): boolean
}

/** A datagram as a STUN message, or null for anything else (DTLS, noise). */
export function readStun(packet: Buffer): StunMessage | null {
  if (packet.length < STUN_HEADER_BYTES) return null
  // The first two bits tell STUN from DTLS on the same port (RFC 7983).
  if ((packet[0] as number) > 3 || packet.readUInt32BE(4) !== STUN_COOKIE) {
    return null
  }
  const attributes = new Map<number, Buffer>()
  let integrityAt: number | null = null
  let at = STUN_HEADER_BYTES
  while (at + 4 <= packet.length) {
    const type = packet.readUInt16BE(at)
    const length = packet.readUInt16BE(at + 2)
    const value = packet.subarray(at + 4, at + 4 + length)
    if (value.length < length) return null
    if (type === STUN_MESSAGE_INTEGRITY) integrityAt = at
    // What follows the signature isn't signed: only what comes before counts.
    else if (integrityAt === null) attributes.set(type, value)
    at += 4 + ((length + 3) & ~3)
  }
  return {
    type: packet.readUInt16BE(0),
    transactionId: packet.subarray(8, STUN_HEADER_BYTES),
    attributes,
    isSignedWith: (password) => {
      if (integrityAt === null) return false
      const signature = packet.subarray(integrityAt + 4, integrityAt + 24)
      return stunIntegrity(packet.subarray(0, integrityAt), password).equals(
        signature,
      )
    },
  }
}
