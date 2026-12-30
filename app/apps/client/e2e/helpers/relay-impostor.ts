import { createHash } from 'node:crypto'
import type { BrowserContext, Route } from '@playwright/test'
import { RTCPeerConnection } from 'werift'

const SESSION = 'impostor'

const answerJson = (route: Route, json: unknown) =>
  route.fulfill({
    json,
    headers: { 'Access-Control-Allow-Origin': '*' },
  })

/** A hash as SDP writes it (`AB:CD:…`). */
const inSdp = (hash: Buffer) =>
  (hash.toString('hex').toUpperCase().match(/../g) ?? []).join(':')

function sha512Of(certPem: string): string {
  const bytes = Buffer.from(
    certPem.replace(/-----[^-]+-----|\s/g, ''),
    'base64',
  )
  return inSdp(createHash('sha512').update(bytes).digest())
}

/** Takes the offer; the answer names both the computer's certificate and its own. */
async function forgeAnswer(
  pc: RTCPeerConnection,
  offer: string,
  key: string,
): Promise<string> {
  await pc.setRemoteDescription({ type: 'offer', sdp: offer })
  await pc.setLocalDescription(await pc.createAnswer())
  if (pc.iceGatheringState !== 'complete') {
    await pc.iceGatheringStateChange.watch((state) => state === 'complete')
  }
  const own = pc.dtlsTransports[0]?.localCertificate?.certPem
  const honest = pc.localDescription?.sdp
  if (!own || !honest) throw new Error('The impostor made no answer')
  const known = inSdp(Buffer.from(key, 'base64url'))
  return honest
    .replace(/^a=fingerprint:.*$/gm, `a=fingerprint:sha-512 ${sha512Of(own)}`)
    .replace(/^m=/m, `a=fingerprint:sha-256 ${known}\r\nm=`)
}

/**
 * A relay that answers a device in the church computer's place, to end its
 * encrypted link itself: for the whole answer it names the computer's
 * certificate (`key`, as its code says it), and for the channel its own, by
 * another hash. `answered` counts the answers a device took from it,
 * `received` is what devices sent it inside the link.
 */
export async function impersonateComputer(
  context: BrowserContext,
  relay: string,
  key: string,
) {
  const peers: RTCPeerConnection[] = []
  const seen = { answered: 0, received: [] as string[] }
  let answer = ''

  await context.route(`${relay}/signal/*/offer`, async (route) => {
    // The browser asks first whether it may send JSON there.
    if (route.request().method() === 'OPTIONS') return route.fallback()
    const pc = new RTCPeerConnection({})
    peers.push(pc)
    pc.onDataChannel.subscribe((channel) =>
      channel.onMessage.subscribe((message) => {
        seen.received.push(message.toString())
      }),
    )
    const { offer } = route.request().postDataJSON() as { offer: string }
    answer = await forgeAnswer(pc, offer, key)
    await answerJson(route, { sessionId: SESSION })
  })
  await context.route(`${relay}/signal/*/answer/${SESSION}`, async (route) => {
    await answerJson(route, { answer })
    seen.answered += 1
  })

  return {
    seen,
    stop: async () => {
      await context.unrouteAll({ behavior: 'ignoreErrors' })
      await Promise.all(peers.splice(0).map((pc) => pc.close()))
    },
  }
}
