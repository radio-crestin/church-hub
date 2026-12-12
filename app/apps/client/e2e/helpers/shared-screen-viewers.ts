import type { BrowserContext } from '@playwright/test'
import { RTCPeerConnection } from 'werift'

import {
  createUnframer,
  sendFramed,
} from '../../src/features/remote-access/tunnel/framing'

/** A headless viewer of a shared screen: when each snapshot reached it, and its bytes. */
export interface LoadViewer {
  /** Arrival time (ms since epoch) of each snapshot, by its seq. */
  arrivals: Map<number, number>
  bytes: () => number
  /** Answered `busy`: the PC takes no more direct viewers. */
  busy: () => boolean
  /** Opens the share's video channel, as the viewer page does (direct only). */
  openVideo: () => Promise<VideoProbe>
  /** Closes only the snapshots' channel, keeping the connection (direct only). */
  closeMain: () => void
  close: () => void
}

/** A viewer's video channel: the PC's text messages on it, the bytes it sent. */
export interface VideoProbe {
  /** Control messages' types, in order: `source`, or `full` / `off`. */
  controls: () => string[]
  bytes: () => number
  /** The PC closed it (or refused it). */
  closed: () => boolean
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** A viewer through the relay: the stream a phone's viewer page reads. */
export async function relayViewer(
  relay: string,
  channel: string,
): Promise<LoadViewer> {
  const arrivals = new Map<number, number>()
  const controller = new AbortController()
  const response = await fetch(`${relay}/shared-screens/${channel}/events`, {
    signal: controller.signal,
  })
  if (!response.ok || !response.body) {
    throw new Error(`Viewer refused: ${response.status}`)
  }
  let bytes = 0
  let buffer = ''
  const decoder = new TextDecoder()
  const reader = response.body.getReader()
  void (async () => {
    try {
      for (
        let read = await reader.read();
        !read.done;
        read = await reader.read()
      ) {
        bytes += read.value.byteLength
        buffer += decoder.decode(read.value, { stream: true })
        for (
          let end = buffer.indexOf('\n\n');
          end >= 0;
          end = buffer.indexOf('\n\n')
        ) {
          const block = buffer.slice(0, end)
          buffer = buffer.slice(end + 2)
          const data = block
            .split('\n')
            .find((line) => line.startsWith('data:'))
          if (block.includes('event: snapshot') && data) {
            arrivals.set(JSON.parse(data.slice(5)).seq, Date.now())
          }
        }
      }
    } catch {
      // Closed by the test.
    }
  })()
  return {
    arrivals,
    bytes: () => bytes,
    busy: () => false,
    openVideo: () => Promise.reject(new Error('No video through the relay')),
    closeMain: () => controller.abort(),
    close: () => controller.abort(),
  }
}

/** A viewer straight from the PC, over WebRTC, as the viewer page's watchDirect. */
export async function directViewer(
  relay: string,
  room: string,
  channel: string,
): Promise<LoadViewer> {
  const arrivals = new Map<number, number>()
  const pc = new RTCPeerConnection({})
  const dc = pc.createDataChannel('shared-screen')
  let bytes = 0
  let busy = false
  await pc.setLocalDescription(await pc.createOffer())
  const offer = await fetch(`${relay}/signal/${room}/offer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ offer: pc.localDescription?.sdp }),
  })
  const { sessionId } = (await offer.json()) as { sessionId: string }
  let answer: string | undefined
  for (let tries = 0; !answer && tries < 60; tries++) {
    await sleep(250)
    const res = await fetch(`${relay}/signal/${room}/answer/${sessionId}`)
    answer = ((await res.json()) as { answer?: string }).answer
  }
  if (!answer) throw new Error('The PC did not answer')
  await pc.setRemoteDescription({ type: 'answer', sdp: answer })
  await new Promise<void>((resolve) => {
    if (dc.readyState === 'open') return resolve()
    dc.stateChanged.subscribe((state) => state === 'open' && resolve())
  })
  const receive = createUnframer((message) => {
    const { type, snapshot } = message as {
      type: string
      snapshot?: { seq: number }
    }
    if (type === 'snapshot' && snapshot) arrivals.set(snapshot.seq, Date.now())
    if (type === 'busy') busy = true
  })
  dc.onMessage.subscribe((data) => {
    const text =
      typeof data === 'string' ? data : Buffer.from(data).toString('utf-8')
    bytes += text.length
    receive(text)
  })
  sendFramed((text) => dc.send(text), { type: 'watch', channel, have: [] })
  return {
    arrivals,
    bytes: () => bytes,
    busy: () => busy,
    openVideo: async () => {
      const video = pc.createDataChannel('share-video')
      const controls: string[] = []
      let videoBytes = 0
      video.onMessage.subscribe((data) => {
        if (typeof data === 'string') controls.push(JSON.parse(data).type)
        else videoBytes += data.byteLength
      })
      let closed = false
      video.stateChanged.subscribe((state) => {
        if (state === 'closed') closed = true
      })
      await new Promise<void>((resolve) => {
        if (video.readyState === 'open') return resolve()
        video.stateChanged.subscribe((state) => state === 'open' && resolve())
      })
      video.send(JSON.stringify({ type: 'hello', h264: true }))
      return {
        controls: () => controls,
        bytes: () => videoBytes,
        closed: () => closed,
      }
    },
    closeMain: () => dc.close(),
    close: () => void pc.close(),
  }
}

/**
 * Keeps a context's viewer pages to the relay: they can't reach the PC's
 * room (the relay's /signal routes), as a phone whose WebRTC fails, so they
 * watch through the relay only.
 */
export async function relayOnly(context: BrowserContext): Promise<void> {
  await context.route('**/signal/**', (route) => route.abort())
}

/**
 * The PC's room, as a viewer page reads it: from the first snapshot the
 * relay sends for `channel` (a short link carries none).
 */
export async function sharedScreenRoom(
  relay: string,
  channel: string,
): Promise<string> {
  const abort = new AbortController()
  const response = await fetch(`${relay}/shared-screens/${channel}/events`, {
    signal: abort.signal,
  })
  const reader = response.body?.getReader()
  const decoder = new TextDecoder()
  let text = ''
  try {
    while (reader) {
      const read = await reader.read()
      if (read.done) break
      text += decoder.decode(read.value, { stream: true })
      const snapshot = /event: snapshot\ndata: (.*)\n/.exec(text)
      if (snapshot) return JSON.parse(snapshot[1]).room
    }
  } finally {
    abort.abort()
  }
  throw new Error(`No snapshot for ${channel}: ${response.status}`)
}
