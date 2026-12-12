import { buildLiveEvent, type LiveEventOptions } from './buildLiveEvent'
import type { LiveEvent, LiveEventName } from './types'
import { createLogger } from '../../utils/logger'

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
  options: LiveEventOptions = {},
): LiveEvent {
  const event: LiveEvent = buildLiveEvent(name, options)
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
