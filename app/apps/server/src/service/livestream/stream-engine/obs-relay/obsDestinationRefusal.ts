import { churchHubIngestOf } from './churchHubIngestOf'
import { isChurchHubService } from './isChurchHubService'
import { keepObsOnChurchHub } from './keepObsOnChurchHub'
import { obsConnection } from '../../obs/websocket-client'
import type { StreamSource } from '../../stream-session'

/** Why a start is refused: OBS would send somewhere the source does not. */
export type StartRefusal = 'obs-not-on-church-hub' | 'obs-still-on-church-hub'

/**
 * Before a start, where OBS sends: OBS → Church Hub needs OBS sending to
 * Church Hub (one set to an older key or address follows first); OBS →
 * YouTube needs OBS not sending to Church Hub, which would not be
 * listening. Null: fine, or not known (OBS not connected, set up by hand).
 */
export async function obsDestinationRefusal(
  source: StreamSource,
): Promise<StartRefusal | null> {
  if (source === 'camera' || !obsConnection.isConnected()) return null
  if (source === 'obs-relay') await keepObsOnChurchHub()
  const service = await obsConnection.getStreamServiceSettings()
  if (source === 'obs-direct') {
    return churchHubIngestOf(service) ? 'obs-still-on-church-hub' : null
  }
  return isChurchHubService(service) ? null : 'obs-not-on-church-hub'
}
