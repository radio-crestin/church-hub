import { churchHubIngestOf } from './churchHubIngestOf'
import { isChurchHubService } from './isChurchHubService'
import { pointObsToChurchHub } from './pointObsToChurchHub'
import { obsConnection } from '../../obs/websocket-client'

/**
 * An OBS set to stream to Church Hub (a key Church Hub gave out) follows a
 * new key, port or address, so it keeps streaming here. Any other
 * destination, an SRT one too, is left as it is.
 */
export async function keepObsOnChurchHub(): Promise<void> {
  if (!obsConnection.isConnected()) return
  const current = await obsConnection.getStreamServiceSettings()
  if (churchHubIngestOf(current) === null || isChurchHubService(current)) return
  await pointObsToChurchHub()
}
