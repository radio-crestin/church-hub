import { isChurchHubService } from './isChurchHubService'
import { saveObsPreviousService } from './obsPreviousService'
import { createLogger } from '../../../../utils/logger'
import { obsConnection } from '../../obs/websocket-client'
import { getIngestKey } from '../config/ingestKey'
import { ingestServerUrlFor } from '../config/ingestServerUrls'
import { getStreamSourceConfig } from '../config/streamSourceConfig'

const logger = createLogger('stream-engine')

/**
 * Sets OBS to stream to Church Hub (after the user agreed): its current
 * destination is kept to give back (restoreObsStreamService), then OBS gets
 * a custom server, this computer's ingest, and the ingest key.
 */
export async function pointObsToChurchHub(): Promise<void> {
  const key = getIngestKey()
  const current = await obsConnection.getStreamServiceSettings()
  if (!isChurchHubService(current, key)) saveObsPreviousService(current)
  const server = ingestServerUrlFor(
    obsConnection.getConnectionStatus().host,
    getStreamSourceConfig().ingestPort,
  )
  await obsConnection.setStreamServiceSettings({
    streamServiceType: 'rtmp_custom',
    streamServiceSettings: { server, key, use_auth: false },
  })
  logger.info(`OBS now streams to Church Hub (${server})`)
}
