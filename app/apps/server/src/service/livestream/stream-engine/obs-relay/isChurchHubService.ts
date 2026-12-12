import type { OBSStreamService } from '../../types'

/** Whether OBS streams to Church Hub's ingest (with its key). */
export function isChurchHubService(
  service: OBSStreamService,
  ingestKey: string,
): boolean {
  return (
    service.streamServiceType === 'rtmp_custom' &&
    service.streamServiceSettings.key === ingestKey
  )
}
