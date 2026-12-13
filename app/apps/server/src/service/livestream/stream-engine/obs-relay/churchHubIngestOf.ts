import type { OBSStreamService } from '../../types'
import { isIssuedIngestKey } from '../config/ingestKey'

/** `srt://host:port?…` read leniently: null when it is not a URL. */
function parseUrl(server: unknown): URL | null {
  try {
    return new URL(String(server))
  } catch {
    return null
  }
}

/**
 * Where OBS streams to, when it is a Church Hub ingest: recognised by its
 * passphrase (a key Church Hub gave out, the current one or an earlier
 * one), whatever address it names, as an OBS on another computer keeps an
 * address that may have changed since. Null: OBS streams somewhere else.
 */
export function churchHubIngestOf(
  service: OBSStreamService,
): { address: string; port: number; passphrase: string } | null {
  if (service.streamServiceType !== 'rtmp_custom') return null
  const url = parseUrl(service.streamServiceSettings.server)
  if (url?.protocol !== 'srt:' || !url.port) return null
  const passphrase = url.searchParams.get('passphrase') ?? ''
  if (!isIssuedIngestKey(passphrase)) return null
  return {
    address: url.hostname.replace(/^\[|\]$/g, ''),
    port: Number(url.port),
    passphrase,
  }
}
