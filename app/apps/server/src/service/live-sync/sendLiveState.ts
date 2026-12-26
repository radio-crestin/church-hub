import type { PublishOutcome } from './createLivePublisher'
import { withOwnClock } from './inOwnClock'
import { liveRequest } from './liveRequest'
import type { LiveTarget } from './liveUrl'
import type { LiveLease, LiveState } from './types'
import { createLogger } from '../../utils/logger'

const logger = createLogger('live-sync')

/** PUT one live state (PUT /live/churches/:id); what the backend did with it. */
export async function sendLiveState(
  target: LiveTarget,
  id: string,
  state: LiveState,
): Promise<PublishOutcome> {
  try {
    const answer = await liveRequest<{ seq: number; lease?: LiveLease | null }>(
      target,
      'PUT',
      '',
      { id, state: withOwnClock(state) },
    )
    const { status, body } = answer
    if (status === 200) return { kind: 'accepted', seq: body.seq }
    if (status === 409 && body.code === 'pc_live') {
      return { kind: 'pcLive', lease: body.lease ?? null }
    }
    if (status === 429 || status >= 500) return { kind: 'unreachable' }
    logger.warning(
      `The backend refused a live state: ${status} ${body.code ?? ''}`,
    )
    return { kind: 'refused', status }
  } catch (error) {
    logger.debug(`Live state not sent: ${error}`)
    return { kind: 'unreachable' }
  }
}
