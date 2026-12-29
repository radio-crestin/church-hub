import { openDevicePeer } from './devicePeers'
import { createLogger } from '../../utils/logger'
import { withoutLanCandidates } from '../lan-access'
import { ICE_SERVERS, type IceServer } from '../signaling/iceServers'
import { toWeriftConfig } from '../signaling/toWeriftConfig'

/** DEBUG=true: how long each step of answering a phone takes. */
const timing = createLogger('timing:tunnel')

/** ICE gathering rarely takes longer; past it the partial answer still works. */
const GATHER_MS = 2500

/**
 * Answers a phone's WebRTC offer, connecting through `iceServers` (the
 * relay's). Returns the SDP answer.
 */
export async function answerTunnelOffer(
  offerSdp: string,
  iceServers: IceServer[] = ICE_SERVERS,
): Promise<string> {
  const pc = await openDevicePeer('relay', toWeriftConfig(iceServers))
  const start = performance.now()
  pc.connectionStateChange.subscribe((state) => {
    if (state === 'connected') {
      timing.debug(`phone connected ${elapsed(start)} after its offer`)
    }
  })
  await pc.setRemoteDescription({
    type: 'offer',
    sdp: withoutLanCandidates(offerSdp),
  })
  await pc.setLocalDescription(await pc.createAnswer())
  if (pc.iceGatheringState !== 'complete') {
    await pc.iceGatheringStateChange.watch(
      (state) => state === 'complete',
      GATHER_MS,
    )
  }
  timing.debug(`answer and ICE gathering: ${elapsed(start)}`)
  const answer = pc.localDescription
  if (!answer) throw new Error('No local description for the phone tunnel')
  return answer.sdp
}

const elapsed = (start: number) => `${Math.round(performance.now() - start)} ms`
