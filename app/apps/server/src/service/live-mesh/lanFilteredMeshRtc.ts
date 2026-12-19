import type { MeshRtc } from './types'
import { withoutLanCandidates } from '../lan-access'

/**
 * `rtc` for the church PC's own mesh: the peers' SDP loses its candidates on
 * the local network while LAN access is off (withoutLanCandidates says why).
 * Only openPcMesh wraps it, since it reads this computer's LAN access; a mesh
 * a spec runs as a device (e2e mesh-probe) keeps the plain werift one.
 */
export function lanFilteredMeshRtc(rtc: MeshRtc): MeshRtc {
  return {
    async offer(iceServers, events) {
      const link = await rtc.offer(iceServers, events)
      return {
        ...link,
        accept: (answerSdp) => link.accept(withoutLanCandidates(answerSdp)),
      }
    },
    answer: (offerSdp, iceServers, events) =>
      rtc.answer(withoutLanCandidates(offerSdp), iceServers, events),
  }
}
