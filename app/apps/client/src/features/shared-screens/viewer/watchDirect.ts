import { fetchIceServers } from '~/features/remote-access/tunnel/fetchIceServers'
import {
  createUnframer,
  sendFramed,
} from '~/features/remote-access/tunnel/framing'
import { iceGathered } from '~/features/remote-access/tunnel/iceGathered'
import { relayFetch } from '~/features/remote-access/tunnel/relayFetch'
import { createLogger } from '~/utils/logger'
import { backoff, wakeableSleep } from './backoff'
import type { Transport, TransportEvents } from './transport'
import type { DirectMessage, WatchRequest } from '../types'

const logger = createLogger('shared-screens:direct')

/** The PC takes offers every 2 s; this covers a slow one. */
const ANSWER_MS = 10_000
const ANSWER_POLL_MS = 250
const OPEN_MS = 10_000
/** The PC pings every 4 s: silence this long means it is gone. */
const SILENCE_MS = 12_000
/** A PC with as many direct viewers as it takes is asked again this late. */
const BUSY_MS = 5 * 60_000

class Busy extends Error {}
/**
 * The PC's room reads closed: not sharing, or its host not seen lately
 * (churchhub-backend signal/hostSeen). Not a failure: the relay serves.
 */
class RoomClosed extends Error {}

/** The PC's channel for the share's video (server shared-screens/directVideo.ts). */
const VIDEO_CHANNEL = 'share-video'

/** Watching the PC directly, which can also send the share's video. */
export interface DirectTransport extends Transport {
  /** A channel for the share's video, while connected; else null. */
  openVideo: () => RTCDataChannel | null
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function answerFor(relay: string, room: string, sessionId: string) {
  const deadline = Date.now() + ANSWER_MS
  while (Date.now() < deadline) {
    const res = await relayFetch(`${relay}/signal/${room}/answer/${sessionId}`)
    const data = (await res.json()) as { answer?: string }
    if (data.answer) return data.answer
    await sleep(ANSWER_POLL_MS)
  }
  throw new Error('The church computer did not answer')
}

/** A data channel to the PC through its share room, open. */
async function connect(relay: string, room: string) {
  const check = await relayFetch(`${relay}/signal/${room}/check`)
  if (!((await check.json()) as { active?: boolean }).active) {
    throw new RoomClosed()
  }
  const pc = new RTCPeerConnection({
    iceServers: await fetchIceServers(relay, room),
  })
  const channel = pc.createDataChannel('shared-screen')
  try {
    await pc.setLocalDescription(await pc.createOffer())
    await iceGathered(pc)
    const res = await relayFetch(`${relay}/signal/${room}/offer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offer: pc.localDescription?.sdp }),
    })
    // Closed since the check.
    if (res.status === 404) throw new RoomClosed()
    if (!res.ok) throw new Error(`The relay refused the offer (${res.status})`)
    const { sessionId } = (await res.json()) as { sessionId: string }
    const answer = await answerFor(relay, room, sessionId)
    await pc.setRemoteDescription({ type: 'answer', sdp: answer })
    await new Promise<void>((resolve, reject) => {
      if (channel.readyState === 'open') return resolve()
      channel.addEventListener('open', () => resolve())
      setTimeout(() => reject(new Error('No direct connection')), OPEN_MS)
    })
  } catch (error) {
    pc.close()
    throw error
  }
  return { pc, channel }
}

/** The PC's room on the relay, and the shared screen to ask it for. */
interface DirectTarget {
  relay: string
  room: string
  channel: string
}

/**
 * Watches the church PC directly over WebRTC, through its room (from the
 * first snapshot, or an older link): the lowest latency near the church,
 * and no relay in between. The PC sends each blob this viewer lacks, then
 * each snapshot. The PC takes a few such viewers (`busy` past them), so
 * this gives way to the relay; it is tried again after any drop.
 */
export function watchDirect(
  { relay, room, channel: shared }: DirectTarget,
  events: TransportEvents & { onBlob: (hash: string, text: string) => void },
  held: () => string[],
): DirectTransport {
  const { sleep: wait, wake } = wakeableSleep()
  let stopped = false
  let current: RTCPeerConnection | null = null
  /** The connection snapshots come over now. */
  let live: RTCPeerConnection | null = null

  /** One connection, until it closes or falls silent. */
  const session = async (target: string) => {
    const { pc, channel } = await connect(relay, target)
    current = pc
    let busy = false
    let up = false
    await new Promise<void>((resolve) => {
      let silence: ReturnType<typeof setTimeout> | undefined
      const done = () => {
        clearTimeout(silence)
        if (live === pc) live = null
        pc.close()
        resolve()
      }
      const heard = () => {
        clearTimeout(silence)
        silence = setTimeout(done, SILENCE_MS)
      }
      const receive = createUnframer((raw) => {
        heard()
        const message = raw as DirectMessage
        if (message.type === 'blob') events.onBlob(message.hash, message.text)
        else if (message.type === 'snapshot') {
          live = pc
          if (!up) events.onUp()
          up = true
          events.onSnapshot(message.snapshot)
        } else if (message.type === 'end') {
          stopped = true
          events.onEnd(message.reason)
        } else if (message.type === 'busy') busy = true
      })
      channel.onmessage = (event) => receive(String(event.data))
      channel.onclose = done
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') done()
      }
      const watch: WatchRequest = {
        type: 'watch',
        channel: shared,
        have: held(),
      }
      sendFramed((text) => channel.send(text), watch)
      heard()
    })
    if (busy) throw new Busy()
  }

  const run = async () => {
    for (let attempt = 0; !stopped; attempt++) {
      try {
        await session(room)
        attempt = 0
      } catch (error) {
        if (error instanceof Busy) {
          logger.info('The church computer is full: watching through the relay')
          await wait(BUSY_MS)
          continue
        }
        if (error instanceof RoomClosed) {
          logger.debug(
            'The church computer is not in its room: the relay serves',
          )
        } else logger.debug('No direct connection', error)
      }
      if (stopped) return
      events.onDown()
      await wait(backoff(attempt, 5000, 60_000))
    }
  }
  void run()

  return {
    wake,
    openVideo: () => live?.createDataChannel(VIDEO_CHANNEL) ?? null,
    stop: () => {
      stopped = true
      current?.close()
      wake()
    },
  }
}
