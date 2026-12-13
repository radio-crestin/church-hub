import { churchHubIngestOf } from './churchHubIngestOf'
import { saveObsPreviousService } from './obsPreviousService'
import { createLogger } from '../../../../utils/logger'
import { obsConnection } from '../../obs/websocket-client'
import { getIngestKey } from '../config/ingestKey'
import { ingestAddressFor, srtCallerUrl } from '../config/ingestUrls'
import { getStreamSourceConfig } from '../config/streamSourceConfig'

const logger = createLogger('stream-engine')

/**
 * Sets OBS to stream to Church Hub (after the user agreed): its current
 * destination is kept to give back (restoreObsStreamService), unless it is
 * already Church Hub's (an older key or port), then OBS gets a custom
 * server, this computer's SRT ingest with the key as its passphrase, and
 * no stream key (OBS does not use one for SRT).
 */
export async function pointObsToChurchHub(): Promise<void> {
  const current = await obsConnection.getStreamServiceSettings()
  if (churchHubIngestOf(current) === null) saveObsPreviousService(current)
  const address = ingestAddressFor(obsConnection.getConnectionStatus().host)
  const { ingestPort } = getStreamSourceConfig()
  await obsConnection.setStreamServiceSettings({
    streamServiceType: 'rtmp_custom',
    streamServiceSettings: {
      server: srtCallerUrl(address, ingestPort, getIngestKey()),
      key: '',
      use_auth: false,
    },
  })
  logger.info(`OBS now streams to Church Hub (srt://${address}:${ingestPort})`)
}
