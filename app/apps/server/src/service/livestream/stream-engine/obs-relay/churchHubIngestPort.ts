import { getExternalInterfaces } from '../../../network'
import type { OBSStreamService } from '../../types'
import { INGEST_APP } from '../config/ingestServerUrls'

const LOOPBACK = ['127.0.0.1', 'localhost', '::1']
const INGEST_URL = new RegExp(`^rtmp://([^/]+):(\\d+)/${INGEST_APP}$`)

/**
 * Where OBS streams to, when it is one of this computer's ingest addresses:
 * its port, else null (OBS streams somewhere else).
 */
export function churchHubIngestPort(service: OBSStreamService): number | null {
  if (service.streamServiceType !== 'rtmp_custom') return null
  const match = INGEST_URL.exec(String(service.streamServiceSettings.server))
  if (!match?.[1] || !match[2]) return null
  const addresses = [
    ...LOOPBACK,
    ...getExternalInterfaces().map((i) => i.address),
  ]
  return addresses.includes(match[1]) ? Number(match[2]) : null
}
