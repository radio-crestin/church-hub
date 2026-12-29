import { crc32 } from 'node:zlib'

import {
  STUN_COOKIE,
  STUN_FINGERPRINT,
  STUN_HEADER_BYTES,
  STUN_MESSAGE_INTEGRITY,
} from './constants'
import { stunIntegrity } from './stunIntegrity'

/** What FINGERPRINT's checksum is mixed with (RFC 8489 §14.7). */
const FINGERPRINT_XOR = 0x5354554e

function attribute(type: number, value: Buffer): Buffer {
  const written = Buffer.alloc(4 + ((value.length + 3) & ~3))
  written.writeUInt16BE(type, 0)
  written.writeUInt16BE(value.length, 2)
  value.copy(written, 4)
  return written
}

/** A signed STUN message, ready to send. */
export function buildStun(
  type: number,
  transactionId: Buffer,
  attributes: Array<[number, Buffer]>,
  password: string,
): Buffer {
  const header = Buffer.alloc(STUN_HEADER_BYTES)
  header.writeUInt16BE(type, 0)
  header.writeUInt32BE(STUN_COOKIE, 4)
  transactionId.copy(header, 8)

  const said = Buffer.concat([
    header,
    ...attributes.map(([kind, value]) => attribute(kind, value)),
  ])
  const signed = Buffer.concat([
    said,
    attribute(STUN_MESSAGE_INTEGRITY, stunIntegrity(said, password)),
  ])
  signed.writeUInt16BE(signed.length - STUN_HEADER_BYTES + 8, 2)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE((crc32(signed) ^ FINGERPRINT_XOR) >>> 0)
  return Buffer.concat([signed, attribute(STUN_FINGERPRINT, checksum)])
}
