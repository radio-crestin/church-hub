/**
 * Headless devices for the WebRTC load test (run.ts starts them): `count`
 * listeners (pick a language and hear it: `listener` as released listener
 * pages do, `adpcm` asking for ADPCM audio, `text` asking for text only) or
 * phones (one tunneled request a second), each a werift peer that posts its
 * offer to the PC side. Prints one JSON line: connect times and the bytes
 * the devices received a second, once all are in and `seconds` went by.
 *
 *   bun scripts/webrtc-load/clients.ts <pcUrl> <listener|adpcm|text|phone> <count> <seconds>
 */
import { type RTCDataChannel, RTCPeerConnection } from 'werift'

const [pcUrl, kind, countArg, secondsArg] = process.argv.slice(2)
const count = Number(countArg)
const seconds = Number(secondsArg)
let received = 0

async function connect(): Promise<number> {
  const started = performance.now()
  const pc = new RTCPeerConnection({ iceServers: [] })
  const channel = pc.createDataChannel(
    kind === 'phone' ? 'church-hub' : 'audio',
  )
  await pc.setLocalDescription(await pc.createOffer())
  if (pc.iceGatheringState !== 'complete') {
    await pc.iceGatheringStateChange.watch((s) => s === 'complete', 5000)
  }
  const res = await fetch(pcUrl as string, {
    method: 'POST',
    body: JSON.stringify({
      kind: kind === 'phone' ? 'phone' : 'listener',
      offer: pc.localDescription?.sdp,
    }),
  })
  if (!res.ok) throw new Error(`offer refused: ${res.status}`)
  const { answer } = (await res.json()) as { answer: string }
  await pc.setRemoteDescription({ type: 'answer', sdp: answer })
  await opened(channel)
  const connectMs = performance.now() - started
  channel.onMessage.subscribe((data) => {
    received += typeof data === 'string' ? data.length : data.byteLength
    if (kind !== 'phone' && String(data).includes('"ping"')) {
      channel.send(JSON.stringify({ type: 'pong' }))
    }
  })
  if (kind === 'phone') askEverySecond(channel)
  else listen(channel)
  return connectMs
}

function opened(channel: RTCDataChannel): Promise<void> {
  return new Promise((resolve, reject) => {
    if (channel.readyState === 'open') return resolve()
    channel.stateChange.subscribe((state) => state === 'open' && resolve())
    setTimeout(() => reject(new Error('channel never opened')), 20_000)
  })
}

function listen(channel: RTCDataChannel) {
  if (kind !== 'listener') {
    channel.send(
      JSON.stringify({
        type: 'preferences',
        audio: kind !== 'text',
        audioFormats: ['ima-adpcm'],
      }),
    )
  }
  channel.send(JSON.stringify({ type: 'select_language', targetId: 'en-1' }))
}

function askEverySecond(channel: RTCDataChannel) {
  let id = 0
  setInterval(() => {
    channel.send(
      JSON.stringify({
        type: 'http',
        id: ++id,
        method: 'GET',
        path: '/api/songs',
        headers: [],
      }),
    )
  }, 1000)
}

const connectTimes = (
  await Promise.allSettled(Array.from({ length: count }, connect))
).flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
received = 0
const from = performance.now()
await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
const elapsed = (performance.now() - from) / 1000
const sorted = connectTimes.sort((a, b) => a - b)
const at = (q: number) =>
  Math.round(sorted[Math.floor(q * (sorted.length - 1))] ?? 0)
process.stdout.write(
  `${JSON.stringify({
    connected: sorted.length,
    connectMsP50: at(0.5),
    connectMsMax: at(1),
    bytesPerSecond: Math.round(received / elapsed),
  })}\n`,
)
process.exit(0)
