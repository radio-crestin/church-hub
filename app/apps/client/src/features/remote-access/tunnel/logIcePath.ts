import { createLogger, isDebugEnabled } from '~/utils/logger'
import { JOIN_TIMING } from '~/utils/timeJoinStep'

const logger = createLogger(JOIN_TIMING)

/**
 * Logs, at debug level (VITE_DEBUG=timing:join), which ICE candidates the
 * connection settled on: host (same network), srflx (through the routers)
 * or relay (through the TURN server), on each side.
 */
export async function logIcePath(pc: RTCPeerConnection): Promise<void> {
  if (!isDebugEnabled(JOIN_TIMING)) return
  const stats = [...(await pc.getStats()).values()]
  const pair = stats.find(
    (stat) => stat.type === 'candidate-pair' && stat.nominated,
  )
  const typeOf = (id: string) =>
    stats.find((stat) => stat.id === id)?.candidateType ?? 'unknown'
  logger.debug(
    pair
      ? `ICE path: phone ${typeOf(pair.localCandidateId)}, computer ${typeOf(pair.remoteCandidateId)}, rtt ${pair.currentRoundTripTime ?? '?'} s`
      : 'ICE path: no nominated pair',
  )
}
