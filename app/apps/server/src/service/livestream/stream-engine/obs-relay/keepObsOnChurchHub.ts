import { churchHubIngestPort } from './churchHubIngestPort'
import { isChurchHubService } from './isChurchHubService'
import { pointObsToChurchHub } from './pointObsToChurchHub'
import { obsConnection } from '../../obs/websocket-client'
import { getIngestKey } from '../config/ingestKey'
import { getStreamSourceConfig } from '../config/streamSourceConfig'

/**
 * After a new key or port: an OBS the user had set to stream to Church Hub
 * gets them too, so it keeps streaming here.
 */
export async function keepObsOnChurchHub(): Promise<void> {
  if (!obsConnection.isConnected()) return
  const current = await obsConnection.getStreamServiceSettings()
  if (churchHubIngestPort(current) === null) return
  const ingest = {
    port: getStreamSourceConfig().ingestPort,
    key: getIngestKey(),
  }
  if (!isChurchHubService(current, ingest)) await pointObsToChurchHub()
}
