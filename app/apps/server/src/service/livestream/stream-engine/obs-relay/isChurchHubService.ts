import { churchHubIngestPort } from './churchHubIngestPort'
import type { OBSStreamService } from '../../types'

/** Whether OBS streams to Church Hub's ingest as it is now: port and key. */
export function isChurchHubService(
  service: OBSStreamService,
  ingest: { port: number; key: string },
): boolean {
  return (
    churchHubIngestPort(service) === ingest.port &&
    service.streamServiceSettings.key === ingest.key
  )
}
