import { getExternalInterfaces } from '../../../network'
import type { OBSStreamService } from '../../types'

const LOOPBACK = ['127.0.0.1', 'localhost', '::1']

/** `srt://host:port?…` read leniently: null when it is not a URL. */
function parseUrl(server: unknown): URL | null {
  try {
    return new URL(String(server))
  } catch {
    return null
  }
}

/**
 * Where OBS streams to, when it is this computer's SRT ingest: its port and
 * passphrase (an older one too), else null (OBS streams somewhere else).
 */
export function churchHubIngestOf(
  service: OBSStreamService,
): { port: number; passphrase: string } | null {
  if (service.streamServiceType !== 'rtmp_custom') return null
  const url = parseUrl(service.streamServiceSettings.server)
  if (url?.protocol !== 'srt:' || !url.port) return null
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = [
    ...LOOPBACK,
    ...getExternalInterfaces().map((i) => i.address),
  ]
  if (!addresses.includes(host)) return null
  return {
    port: Number(url.port),
    passphrase: url.searchParams.get('passphrase') ?? '',
  }
}
