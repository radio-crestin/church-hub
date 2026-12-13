import { churchHubIngestOf } from './churchHubIngestOf'
import type { OBSStreamService } from '../../types'

/** Whether OBS streams to Church Hub's ingest as it is now: port and key. */
export function isChurchHubService(
  service: OBSStreamService,
  ingest: { port: number; key: string },
): boolean {
  const current = churchHubIngestOf(service)
  return current?.port === ingest.port && current.passphrase === ingest.key
}
