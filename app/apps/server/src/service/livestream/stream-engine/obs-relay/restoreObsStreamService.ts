import { churchHubIngestOf } from './churchHubIngestOf'
import { forgetObsAttempts } from './obsAttempts'
import {
  forgetObsPreviousService,
  readObsPreviousService,
} from './obsPreviousService'
import { createLogger } from '../../../../utils/logger'
import { stopObsStream } from '../../obs/stopObsStream'
import { obsConnection } from '../../obs/websocket-client'

const logger = createLogger('stream-engine')

/**
 * Gives OBS back the stream destination it had before Church Hub's. An OBS
 * still trying to reach Church Hub is stopped first: it takes no settings
 * while it streams.
 */
export async function restoreObsStreamService(): Promise<void> {
  const previous = readObsPreviousService()
  if (!previous) {
    throw new Error('Church Hub has not changed OBS’s stream settings')
  }
  const current = await obsConnection.getStreamServiceSettings()
  if (churchHubIngestOf(current) !== null) await stopObsStream()
  await obsConnection.setStreamServiceSettings(previous)
  forgetObsPreviousService()
  forgetObsAttempts()
  logger.info(
    `OBS streams to its own destination again (${previous.streamServiceType})`,
  )
}
