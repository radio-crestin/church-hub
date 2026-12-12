import { randomUUID } from 'node:crypto'

import { toLiveContent } from './toLiveContent'
import { toLiveStreamInfo } from './toLiveStreamInfo'
import { LIVE_EVENT_VERSION, type LiveEvent } from './types'
import { obsConnection } from '../livestream/obs/websocket-client'
import { getStreamSession } from '../livestream/stream-session'
import { getPresentationState } from '../presentation/presentation-state'
import type { PresentationState } from '../presentation/types'

export interface LiveEventOptions {
  /** The presentation to describe; the one now when not given. */
  state?: PresentationState
  data?: Record<string, unknown>
}

/**
 * The envelope of an event named `name`: the stream and `state` as they are
 * at this moment. Live events go out through emitLiveEvent; a webhook's
 * `webhook.test` is built the same way and sent only to that webhook.
 */
export function buildLiveEvent<Name extends string>(
  name: Name,
  options: LiveEventOptions = {},
): Omit<LiveEvent, 'event'> & { event: Name } {
  const state = options.state ?? getPresentationState()
  const now = Date.now()
  return {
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
}
