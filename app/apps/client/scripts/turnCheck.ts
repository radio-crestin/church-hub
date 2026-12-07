/**
 * Checks a relay's TURN server end to end: opens a hosted room with
 * `hostKey`, asks the relay for the room's ICE servers as a device does
 * (GET /signal/:room/ice-servers), then connects two relay-only peers in
 * Chromium through them. Prints how long gathering a relay candidate and
 * connecting took; fails when the relay hands out no TURN server or the TURN
 * server refuses its credentials. Use it after deploying a TURN server.
 *
 *   bun scripts/turnCheck.ts   (from app/apps/client) <relay url> <host key (22+ base64url chars)>
 */
import { createHash } from 'node:crypto'
import { chromium } from '@playwright/test'

const [relay, hostKey] = process.argv.slice(2) as [string, string]
const room = `h1${createHash('sha256').update(hostKey).digest('base64url')}`
const host = {
  authorization: `Bearer ${hostKey}`,
  'Content-Type': 'application/json',
}

const registered = await fetch(`${relay}/signal/register`, {
  method: 'POST',
  headers: host,
  body: JSON.stringify({ secret: room }),
})
if (!registered.ok) throw new Error(`room not opened: ${registered.status}`)
const { iceServers } = (await (
  await fetch(`${relay}/signal/${room}/ice-servers`)
).json()) as { iceServers: RTCIceServer[] }
if (!iceServers.some((server) => server.username)) {
  throw new Error('the relay hands out no TURN server')
}

const browser = await chromium.launch()
const page = await browser.newPage()
const result = await page.evaluate(async (iceServers) => {
  const config: RTCConfiguration = { iceServers, iceTransportPolicy: 'relay' }
  const started = performance.now()
  // Gathering ends once the TURN allocation does; no relay candidate by
  // then means the TURN server refused the credentials (or can't be reached).
  const gathered = (pc: RTCPeerConnection) =>
    new Promise<number>((resolve, reject) => {
      let relayAt = 0
      pc.onicecandidate = ({ candidate }) => {
        if (candidate?.type === 'relay' && !relayAt) {
          relayAt = performance.now() - started
        }
        if (candidate) return
        if (relayAt) resolve(relayAt)
        else
          reject(new Error('no relay candidate: TURN refused or unreachable'))
      }
    })
  const a = new RTCPeerConnection(config)
  const b = new RTCPeerConnection(config)
  const channel = a.createDataChannel('check')
  const opened = new Promise<number>((resolve) => {
    channel.onopen = () => resolve(performance.now() - started)
  })
  const aGathered = gathered(a)
  await a.setLocalDescription(await a.createOffer())
  const relayAt = await aGathered
  await b.setRemoteDescription(a.localDescription as RTCSessionDescription)
  const bGathered = gathered(b)
  await b.setLocalDescription(await b.createAnswer())
  await bGathered
  await a.setRemoteDescription(b.localDescription as RTCSessionDescription)
  const openAt = await opened
  return {
    relayCandidateMs: Math.round(relayAt),
    connectedMs: Math.round(openAt),
  }
}, iceServers)
await browser.close()
await fetch(`${relay}/signal/unregister`, {
  method: 'POST',
  headers: host,
  body: JSON.stringify({ secret: room }),
})
process.stdout.write(`${JSON.stringify(result)}\n`)
