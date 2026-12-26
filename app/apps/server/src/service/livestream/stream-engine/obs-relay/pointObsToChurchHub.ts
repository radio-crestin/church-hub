import { churchHubIngestOf } from './churchHubIngestOf'
import {
  readObsPreviousService,
  saveObsPreviousService,
} from './obsPreviousService'
import { requireSupportedObs } from './obsVersion'
import { createLogger } from '../../../../utils/logger'
import { stopObsStream } from '../../obs/stopObsStream'
import { obsConnection } from '../../obs/websocket-client'
import { getIngestKey } from '../config/ingestKey'
import { ingestAddressFor, srtCallerUrl } from '../config/ingestUrls'
import { getStreamSourceConfig } from '../config/streamSourceConfig'

const logger = createLogger('stream-engine')

/**
 * Sets OBS to stream to Church Hub (after the user agreed, or to follow a
 * new key, port or address): OBS gets a custom server, this computer's SRT
 * ingest with the key as its passphrase, and no stream key (SRT uses
 * none). OBS's own destination is kept to give back
 * (restoreObsStreamService): the first one only, until it is given back,
 * and never a Church Hub one. An OBS still trying an earlier address of
 * Church Hub's is stopped first: it takes no settings while it streams.
 * OBS older than 28 is refused.
 */
export async function pointObsToChurchHub(): Promise<void> {
  await requireSupportedObs()
  const current = await obsConnection.getStreamServiceSettings()
  if (churchHubIngestOf(current) === null) {
    if (readObsPreviousService() === null) saveObsPreviousService(current)
    else logger.warning('OBS’s earlier destination is still kept: not this one')
  } else {
    await stopObsStream()
  }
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
