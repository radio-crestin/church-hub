import { timeJoinStep } from '~/utils/timeJoinStep'
import { createTunnel, type Tunnel } from './createTunnel'
import { fetchIceServers } from './fetchIceServers'
import { iceGathered } from './iceGathered'
import { logIcePath } from './logIcePath'
import { relayFetch } from './relayFetch'
import type { RemotePairing } from '../service/remotePairing'

/** The computer answers at once (a released one looks every 2 s); this covers a slow one. */
const ANSWER_MS = 20_000
const ANSWER_POLL_MS = 300
const OPEN_MS = 15_000
/** How long a dropped connection may take to come back by itself. */
const DISCONNECTED_MS = 5000

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function channelOpen(channel: RTCDataChannel) {
  return new Promise<void>((resolve, reject) => {
    if (channel.readyState === 'open') return resolve()
    channel.addEventListener('open', () => resolve())
    setTimeout(() => reject(new Error('The computer did not connect')), OPEN_MS)
  })
}

async function waitForAnswer(
  { relay, room }: RemotePairing,
  sessionId: string,
): Promise<string> {
  const deadline = Date.now() + ANSWER_MS
  while (Date.now() < deadline) {
    const res = await relayFetch(`${relay}/signal/${room}/answer/${sessionId}`)
    const data = (await res.json()) as { answer?: string }
    if (data.answer) return data.answer
    await sleep(ANSWER_POLL_MS)
  }
  throw new Error('The computer did not answer')
}

/** Leaves the offer in the computer's room; the session id its answer comes by. */
async function sendOffer(
  { relay, room }: RemotePairing,
  offer: string | undefined,
): Promise<string> {
  const res = await relayFetch(`${relay}/signal/${room}/offer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ offer }),
  })
  if (!res.ok) throw new Error(`The relay refused the offer (${res.status})`)
  return ((await res.json()) as { sessionId: string }).sessionId
}

/**
 * Connects to the computer over WebRTC through the signaling relay; throws
 * when the computer isn't there (remote access off, or the computer off).
 */
export async function openTunnel(pairing: RemotePairing): Promise<Tunnel> {
  const iceServers = await timeJoinStep('ICE servers', () =>
    fetchIceServers(pairing.relay, pairing.room),
  )
  const pc = new RTCPeerConnection({ iceServers })
  const channel = pc.createDataChannel('church-hub')
  try {
    await timeJoinStep('offer and ICE gathering', async () => {
      await pc.setLocalDescription(await pc.createOffer())
      await iceGathered(pc)
    })
    const sessionId = await timeJoinStep('offer sent to the relay', () =>
      sendOffer(pairing, pc.localDescription?.sdp),
    )
    const answer = await timeJoinStep('answer from the computer', () =>
      waitForAnswer(pairing, sessionId),
    )
    await timeJoinStep('connection (ICE, DTLS, channel)', async () => {
      await pc.setRemoteDescription({ type: 'answer', sdp: answer })
      await channelOpen(channel)
    })
    void logIcePath(pc)
  } catch (error) {
    pc.close()
    throw error
  }
  const tunnel = createTunnel(channel)
  tunnel.onClose(() => pc.close())
  closeWhenStalled(pc, tunnel)
  return tunnel
}

/**
 * A computer switched off or gone from the network closes nothing: the
 * connection goes "disconnected", then "failed" only after many seconds.
 * A short drop (a Wi-Fi roam) recovers on its own within DISCONNECTED_MS;
 * past it, or on "failed", the tunnel closes and its owner reconnects.
 */
function closeWhenStalled(pc: RTCPeerConnection, tunnel: Tunnel) {
  let stalled: ReturnType<typeof setTimeout> | undefined
  pc.addEventListener('connectionstatechange', () => {
    clearTimeout(stalled)
    if (pc.connectionState === 'failed') tunnel.close()
    if (pc.connectionState !== 'disconnected') return
    stalled = setTimeout(() => {
      if (pc.connectionState === 'disconnected') tunnel.close()
    }, DISCONNECTED_MS)
  })
}
