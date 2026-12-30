import { timeJoinStep } from '~/utils/timeJoinStep'
import { channelDrained } from './channelDrained'
import { channelOpen } from './channelOpen'
import { closeWhenStalled } from './closeWhenStalled'
import { createTunnel, type Tunnel } from './createTunnel'
import { fetchIceServers } from './fetchIceServers'
import { iceGathered } from './iceGathered'
import { logIcePath } from './logIcePath'
import { relayFetch } from './relayFetch'
import type { RemotePairing } from '../service/remotePairing'

/** The computer answers at once (a released one looks every 2 s); this covers a slow one. */
const ANSWER_MS = 20_000
const ANSWER_POLL_MS = 300

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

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
 * Throws unless every certificate `answer` names is the known computer's. A
 * browser takes other hashes than SHA-256 too, and one named for the channel
 * over one named for the whole answer: any line but the known one is refused.
 */
function requireComputer(answer: string, fingerprint: string) {
  const known = `a=fingerprint:sha-256 ${fingerprint}`.toUpperCase()
  const named = answer
    .toUpperCase()
    .split(/[\r\n]+/)
    .filter((line) => line.includes('FINGERPRINT'))
  if (named.length === 0 || named.some((line) => line !== known)) {
    throw new Error('Another computer answered in its place')
  }
}

/**
 * Connects to the computer over WebRTC through the signaling relay; throws
 * when the computer isn't there (remote access off, or the computer off), or
 * when what answered isn't the computer this device knows (`fingerprint`, its
 * certificate's): the relay only introduces the two, it is not taken at its
 * word.
 */
export async function openTunnel(
  pairing: RemotePairing,
  fingerprint?: string,
): Promise<Tunnel> {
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
    if (fingerprint) requireComputer(answer, fingerprint)
    await timeJoinStep('connection (ICE, DTLS, channel)', async () => {
      await pc.setRemoteDescription({ type: 'answer', sdp: answer })
      await channelOpen(channel)
    })
    void logIcePath(pc)
  } catch (error) {
    pc.close()
    throw error
  }
  const tunnel = createTunnel(channel, channelDrained(channel))
  tunnel.onClose(() => pc.close())
  closeWhenStalled(pc, tunnel)
  return tunnel
}
