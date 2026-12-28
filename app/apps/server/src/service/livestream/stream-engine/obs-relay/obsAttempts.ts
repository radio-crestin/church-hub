import { churchHubIngestOf } from './churchHubIngestOf'
import { createLogger } from '../../../../utils/logger'
import { toErrorMessage } from '../../../../utils/toErrorMessage'
import { obsConnection } from '../../obs/websocket-client'
import { getStreamSession } from '../../stream-session'
import { getStreamSourceConfig } from '../config/streamSourceConfig'
import type { ObsProblem } from '../types'

const logger = createLogger('stream-engine')

/** An attempt this old says nothing about OBS now. */
const SHOWN_FOR_MS = 10 * 60_000

let failedAt: number | null = null
let connecting = false

/**
 * OBS trying to stream to Church Hub while no livestream runs here: nobody
 * listens, and OBS only says it could not connect. Its first try fails as
 * STARTING then STOPPED; an OBS that was connected before keeps
 * RECONNECTING.
 */
export function watchObsAttempts(): void {
  obsConnection.onEvent((eventType, { outputState }) => {
    if (eventType !== 'StreamStateChanged') return
    const failed =
      outputState === 'OBS_WEBSOCKET_OUTPUT_RECONNECTING' ||
      (outputState === 'OBS_WEBSOCKET_OUTPUT_STOPPED' && connecting)
    connecting = outputState === 'OBS_WEBSOCKET_OUTPUT_STARTING'
    if (outputState === 'OBS_WEBSOCKET_OUTPUT_STARTED') failedAt = null
    if (failed && !getStreamSession()) {
      noteFailure().catch((error) =>
        logger.warning(
          `Where OBS tried to stream is not known: ${toErrorMessage(error)}`,
        ),
      )
    }
  })
}

async function noteFailure() {
  const service = await obsConnection.getStreamServiceSettings()
  if (churchHubIngestOf(service) === null) return
  failedAt = Date.now()
  logger.warning(
    'OBS tried to stream to Church Hub, but no livestream runs: start it in Church Hub',
  )
}

/** A livestream starts, or OBS sends elsewhere: its earlier tries are over. */
export function forgetObsAttempts(): void {
  failedAt = null
}

/** With no livestream running: OBS tried to stream here, and what is in its way. */
export function obsAttemptProblem(): ObsProblem | null {
  if (failedAt === null || Date.now() - failedAt > SHOWN_FOR_MS) return null
  return {
    kind: 'obs',
    reason:
      getStreamSourceConfig().source === 'obs-relay'
        ? 'not-started'
        : 'still-on-church-hub',
  }
}
