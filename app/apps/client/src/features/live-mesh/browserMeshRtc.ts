import { iceGathered } from '~/features/remote-access'
import type {
  MeshRtc,
  RtcEvents,
  RtcLink,
} from '../../../../server/src/service/live-mesh'

/** A dropped connection may come back by itself within this. */
const DISCONNECTED_MS = 5000

const LABEL = 'live'

/** Tells the mesh what becomes of `channel` and of its connection. */
function wire(
  pc: RTCPeerConnection,
  channel: RTCDataChannel,
  events: RtcEvents,
): void {
  channel.onopen = () => events.onOpen()
  channel.onclose = () => events.onClose()
  channel.onmessage = (event: MessageEvent) => {
    if (typeof event.data === 'string') events.onMessage(event.data)
  }
  if (channel.readyState === 'open') events.onOpen()
  let stalled: ReturnType<typeof setTimeout> | undefined
  pc.addEventListener('connectionstatechange', () => {
    clearTimeout(stalled)
    const state = pc.connectionState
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
      pc.close()
    },
  }
}

/**
 * The page's mesh connections, on the browser's RTCPeerConnection, with
 * the ICE servers the backend named (as remote access: the complete SDP,
 * no trickle). Throws where WebRTC is blocked: the mesh then does without.
 */
export const browserMeshRtc: MeshRtc = {
  async offer(iceServers, events) {
    const pc = new RTCPeerConnection({ iceServers })
    const channel = pc.createDataChannel(LABEL, { ordered: true })
    wire(pc, channel, events)
    await pc.setLocalDescription(await pc.createOffer())
    await iceGathered(pc)
    return {
      ...link(pc, () => channel),
      sdp: pc.localDescription?.sdp ?? '',
      accept: (sdp) => pc.setRemoteDescription({ type: 'answer', sdp }),
    }
  },

  async answer(offerSdp, iceServers, events) {
    const pc = new RTCPeerConnection({ iceServers })
    let channel: RTCDataChannel | null = null
    pc.ondatachannel = ({ channel: opened }) => {
      if (channel || opened.label !== LABEL) return opened.close()
      channel = opened
      wire(pc, opened, events)
    }
    await pc.setRemoteDescription({ type: 'offer', sdp: offerSdp })
    await pc.setLocalDescription(await pc.createAnswer())
    await iceGathered(pc)
    return { ...link(pc, () => channel), sdp: pc.localDescription?.sdp ?? '' }
  },
}
