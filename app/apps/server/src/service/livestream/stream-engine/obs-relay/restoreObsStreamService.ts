import {
  forgetObsPreviousService,
  readObsPreviousService,
} from './obsPreviousService'
import { createLogger } from '../../../../utils/logger'
import { obsConnection } from '../../obs/websocket-client'

const logger = createLogger('stream-engine')

/** Gives OBS back the stream destination it had before Church Hub's. */
export async function restoreObsStreamService(): Promise<void> {
  const previous = readObsPreviousService()
  if (!previous) {
    throw new Error('Church Hub has not changed OBS’s stream settings')
  }
  await obsConnection.setStreamServiceSettings(previous)
  forgetObsPreviousService()
  logger.info(
    `OBS streams to its own destination again (${previous.streamServiceType})`,
  )
}
