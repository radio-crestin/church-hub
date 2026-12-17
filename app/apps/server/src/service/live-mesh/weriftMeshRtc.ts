import { type RTCDataChannel, RTCPeerConnection } from 'werift'

import type { MeshRtc, RtcEvents, RtcLink } from './types'
import { withoutLanCandidates } from '../lan-access'
import { closeIfNeverConnected } from '../signaling/closeIfNeverConnected'
import type { IceServer } from '../signaling/iceServers'
import { toWeriftConfig } from '../signaling/toWeriftConfig'

/** STUN candidates come in well under this; past it the SDP goes as is. */
const GATHER_MS = 2500
/** A dropped connection may come back by itself within this. */
const DISCONNECTED_MS = 5000

const LABEL = 'live'

function gathered(pc: RTCPeerConnection): Promise<unknown> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return Promise.race([
    pc.iceGatheringStateChange.watch((state) => state === 'complete'),
    new Promise((resolve) => setTimeout(resolve, GATHER_MS)),
  ])
}

/** Tells the mesh what becomes of `channel` and of its connection. */
function wire(
  pc: RTCPeerConnection,
  channel: RTCDataChannel,
  events: RtcEvents,
): void {
  channel.stateChange.subscribe((state) => {
    if (state === 'open') events.onOpen()
    if (state === 'closed') events.onClose()
  })
  channel.onMessage.subscribe((data) =>
    events.onMessage(
      typeof data === 'string' ? data : Buffer.from(data).toString('utf-8'),
    ),
  )
  if (channel.readyState === 'open') events.onOpen()
  let stalled: ReturnType<typeof setTimeout> | undefined
  pc.connectionStateChange.subscribe((state) => {
    clearTimeout(stalled)
    if (state === 'failed' || state === 'closed') events.onClose()
    if (state === 'disconnected') {
      stalled = setTimeout(events.onClose, DISCONNECTED_MS)
    }
  })
}

function link(
  pc: RTCPeerConnection,
  channel: () => RTCDataChannel | null,
): Omit<RtcLink, 'sdp'> {
  return {
    send(text) {
      const open = channel()
      if (open?.readyState === 'open') open.send(text)
    },
    close() {
      channel()?.close()
      void pc.close()
    },
  }
}

function newConnection(iceServers: IceServer[]): RTCPeerConnection {
  const pc = new RTCPeerConnection({
    ...toWeriftConfig(iceServers),
    bundlePolicy: 'max-bundle',
  })
  closeIfNeverConnected(pc)
  return pc
}

/**
 * The church PC's mesh connections, on werift (as remote access): STUN
 * only, never TURN (toWeriftConfig says why); a browser that needs TURN
 * relays its own side.
 */
export const weriftMeshRtc: MeshRtc = {
  async offer(iceServers, events) {
    const pc = newConnection(iceServers)
    const channel = pc.createDataChannel(LABEL, { ordered: true })
    wire(pc, channel, events)
    await pc.setLocalDescription(await pc.createOffer())
    await gathered(pc)
    return {
      ...link(pc, () => channel),
      sdp: pc.localDescription?.sdp ?? '',
      async accept(answerSdp) {
        await pc.setRemoteDescription({
          type: 'answer',
          sdp: withoutLanCandidates(answerSdp),
        })
      },
    }
  },

  async answer(offerSdp, iceServers, events) {
    const pc = newConnection(iceServers)
    let channel: RTCDataChannel | null = null
    pc.onDataChannel.subscribe((opened) => {
      if (channel || opened.label !== LABEL) return opened.close()
      channel = opened
      wire(pc, opened, events)
    })
    await pc.setRemoteDescription({
      type: 'offer',
      sdp: withoutLanCandidates(offerSdp),
    })
    await pc.setLocalDescription(await pc.createAnswer())
    await gathered(pc)
    return { ...link(pc, () => channel), sdp: pc.localDescription?.sdp ?? '' }
  },
}
