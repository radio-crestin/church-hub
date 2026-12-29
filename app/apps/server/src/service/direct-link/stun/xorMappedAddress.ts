import { STUN_COOKIE } from './constants'

/** The IPv4 address a request came from, as its answer says it. */
export function xorMappedAddress(address: string, port: number): Buffer {
  const value = Buffer.alloc(8)
  value.writeUInt8(1, 1)
  value.writeUInt16BE(port ^ (STUN_COOKIE >>> 16), 2)
  const ip = Buffer.from(address.split('.').map(Number)).readUInt32BE(0)
  value.writeUInt32BE((ip ^ STUN_COOKIE) >>> 0, 4)
  return value
}
