import { randomUUID } from 'node:crypto'

import { toLiveContent } from './toLiveContent'
import { toLiveStreamInfo } from './toLiveStreamInfo'
import { LIVE_EVENT_VERSION, type LiveEvent, type LiveEventName } from './types'
import { createLogger } from '../../utils/logger'
import { obsConnection } from '../livestream/obs/connection'
import { getStreamSession } from '../livestream/stream-session'
import { getPresentationState } from '../presentation/presentation-state'
import type { PresentationState } from '../presentation/types'

const logger = createLogger('live-events')

type LiveEventListener = (event: LiveEvent) => void

const listeners = new Set<LiveEventListener>()

/**
 * Calls `listener` with every live event, synchronously: it must return at
 * once (queue slow work). Returns the function that stops it.
 */
export function onLiveEvent(listener: LiveEventListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Sends `name` to every listener, describing the stream and `state` (the
 * presentation now, when not given) as they are at this moment.
 */
export function emitLiveEvent(
  name: LiveEventName,
  options: { state?: PresentationState; data?: Record<string, unknown> } = {},
): LiveEvent {
  const state = options.state ?? getPresentationState()
  const now = Date.now()
  const event: LiveEvent = {
    version: LIVE_EVENT_VERSION,
    id: `evt_${randomUUID()}`,
    event: name,
    occurredAt: new Date(now).toISOString(),
    stream: toLiveStreamInfo(getStreamSession(), now),
    content: toLiveContent(state),
    screen: {
      isPresenting: state.isPresenting,
      isHidden: state.isHidden,
      obsScene: obsConnection.getCurrentScene(),
    },
    ...(options.data && { data: options.data }),
  }
  logger.debug(`${name} (${event.id})`)
  for (const listener of listeners) {
    // A failing listener must not keep the event from the others.
    try {
      listener(event)
    } catch (error) {
      logger.error(`Live event listener failed on ${name}: ${error}`)
    }
  }
  return event
}
