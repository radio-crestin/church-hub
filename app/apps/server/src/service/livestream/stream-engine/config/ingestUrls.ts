import { getExternalInterfaces } from '../../../network'

/**
 * The ingest is SRT with a passphrase (the ingest key): a caller without it
 * is refused in the handshake, before any media, and the link is encrypted
 * (AES-256). OBS takes these options in its custom server URL.
 */
const SRT_KEY_LENGTH = 32
/** Room for a LAN's retransmissions: OBS's default is 120 ms. */
const SRT_LATENCY_US = 200_000

/** Where OBS (the SRT caller) streams to. */
export function srtCallerUrl(address: string, port: number, key: string) {
  const host = address.includes(':') ? `[${address}]` : address
  return `srt://${host}:${port}?mode=caller&passphrase=${key}&pbkeylen=${SRT_KEY_LENGTH}&latency=${SRT_LATENCY_US}`
}

/** What FFmpeg listens on: only a caller with the passphrase gets in. */
export function srtListenerUrl(host: string, port: number, key: string) {
  return `srt://${host}:${port}?mode=listener&passphrase=${key}&pbkeylen=${SRT_KEY_LENGTH}&enforced_encryption=1`
}

/** This computer's own address and its address on the network, if any. */
export function ingestAddresses(): { local: string; lan: string | null } {
  const [lan] = getExternalInterfaces()
  return { local: '127.0.0.1', lan: lan?.address ?? null }
}

/**
 * The address for an OBS at `obsHost`: the loopback one when OBS runs here,
 * else this computer's address on OBS's network (the same first three
 * numbers).
 */
export function ingestAddressFor(obsHost: string): string {
  if (['127.0.0.1', 'localhost', '::1'].includes(obsHost)) return '127.0.0.1'
  const prefix = obsHost.split('.').slice(0, 3).join('.')
  const interfaces = getExternalInterfaces()
  const sameNetwork = interfaces.find((i) => i.address.startsWith(`${prefix}.`))
  return (sameNetwork ?? interfaces[0])?.address ?? '127.0.0.1'
}
