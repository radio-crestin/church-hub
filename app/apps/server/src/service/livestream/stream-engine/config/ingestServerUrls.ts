import { getExternalInterfaces } from '../../../network'

/** The app name in the ingest URL: `rtmp://<address>:<port>/live`. */
export const INGEST_APP = 'live'

export interface IngestServerUrls {
  /** OBS on this computer. */
  local: string
  /** OBS on another computer of the network, or null with no network. */
  lan: string | null
}

const urlFor = (address: string, port: number) =>
  `rtmp://${address}:${port}/${INGEST_APP}`

/** Where OBS streams to: this computer's own address and its network one. */
export function ingestServerUrls(port: number): IngestServerUrls {
  const [lan] = getExternalInterfaces()
  return {
    local: urlFor('127.0.0.1', port),
    lan: lan ? urlFor(lan.address, port) : null,
  }
}

/**
 * The URL for an OBS at `obsHost`: the loopback one when OBS runs here, else
 * this computer's address on OBS's network (the same first three numbers).
 */
export function ingestServerUrlFor(obsHost: string, port: number): string {
  if (['127.0.0.1', 'localhost', '::1'].includes(obsHost)) {
    return urlFor('127.0.0.1', port)
  }
  const prefix = obsHost.split('.').slice(0, 3).join('.')
  const interfaces = getExternalInterfaces()
  const sameNetwork = interfaces.find((i) => i.address.startsWith(`${prefix}.`))
  const address = (sameNetwork ?? interfaces[0])?.address ?? '127.0.0.1'
  return urlFor(address, port)
}
