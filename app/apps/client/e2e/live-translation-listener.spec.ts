import { createHash } from 'node:crypto'
import { expect, type Page, test } from '@playwright/test'

import { startSignalingRelay } from './helpers/signaling-relay'
import { recordIceServers, TURN_ENV, turnServersOf } from './helpers/turn-relay'
import { createAdpcmEncoder } from '../../server/src/service/live-translation/imaAdpcm'
import { SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * Live translation's listener link (/listen/<id>, served by the relay): a
 * listener joins with the room id alone and hears the host. For a hosted
 * room the host's calls need the host key the computer keeps to itself; a
 * released app's room (32-character id, no key) works as it always has. The
 * host here is a page doing what the computer does (startSignalingRelay.ts):
 * register, take the offers, answer them, send languages and text, and
 * audio as ADPCM frames to a page that asks for them (stream.ts).
 */

// Chromium hides host addresses behind mDNS names; connect by address.
test.use({
  launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
})

const HOST_KEY = 'e2e-host-key-0123456789abcdefghijklmnopqrstu'
/** The hosted room's id: "h1" + SHA-256 of its key (hostedRoom.ts). */
const ROOM = `h1${createHash('sha256').update(HOST_KEY).digest('base64url')}`
/** 100 ms of a 440 Hz tone as the PC sends it: one IMA ADPCM frame. */
const ADPCM_FRAME = (() => {
  const pcm = Buffer.alloc(4800)
  for (let i = 0; i < 2400; i++) {
    pcm.writeInt16LE(
      Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / 24000)),
      i * 2,
    )
  }
  return [...createAdpcmEncoder()(pcm)]
})()
/** A room id as the released apps make it, hosted without a key. */
const OLD_ROOM = 'listenere2eroomsecret0123456789a'

let stopRelay: () => Promise<void>
test.beforeAll(async () => {
  // With a TURN server to hand out, down: listeners still connect directly.
  stopRelay = await startSignalingRelay(undefined, undefined, TURN_ENV)
})
test.afterAll(() => stopRelay())

/**
 * Opens the room as its host and answers every offer, in the page; with no
 * host key, exactly as the released apps do. It offers listeners `languages`.
 */
async function hostRoom(
  page: Page,
  secret: string,
  hostKey: string | null,
  languages = ['en'],
) {
  await page.goto(`${SIGNALING_RELAY_URL}/signal/${secret}/check`)
  await page.evaluate(
    async ({ secret, hostKey, adpcmFrame, languages }) => {
      const authorization: Record<string, string> = hostKey
        ? { authorization: `Bearer ${hostKey}` }
        : {}
      const post = (path: string, body: unknown) =>
        fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authorization },
          body: JSON.stringify(body),
        })
      const registered = await post('/signal/register', { secret })
      if (!registered.ok) throw new Error(`register: ${registered.status}`)

      const answerOffer = async (sessionId: string, offer: string) => {
        const pc = new RTCPeerConnection()
        pc.ondatachannel = ({ channel }) => {
          channel.onopen = () =>
            channel.send(
              JSON.stringify({
                type: 'available_languages',
                languages: languages.map((code) => ({
                  targetId: `${code}-1`,
                  code,
                })),
              }),
            )
          channel.onmessage = ({ data }) => {
            const message = JSON.parse(data)
            if (
              message.type === 'preferences' &&
              message.audioFormats?.includes('ima-adpcm')
            ) {
              channel.send(Uint8Array.from(adpcmFrame))
            }
            if (message.type !== 'select_language') return
            channel.send(
              JSON.stringify({ type: 'text', text: 'Grace and peace' }),
            )
          }
        }
        await pc.setRemoteDescription({ type: 'offer', sdp: offer })
        await pc.setLocalDescription(await pc.createAnswer())
        await new Promise((resolve) => {
          if (pc.iceGatheringState === 'complete') return resolve(null)
          pc.onicegatheringstatechange = () =>
            pc.iceGatheringState === 'complete' && resolve(null)
          setTimeout(resolve, 1500)
        })
        await post(`/signal/${secret}/answer`, {
          sessionId,
          answer: pc.localDescription?.sdp,
        })
      }

      setInterval(async () => {
        const res = await fetch(`/signal/${secret}/offers`, {
          headers: authorization,
        })
        const { offers } = (await res.json()) as {
          offers: Array<{ sessionId: string; offer: string }>
        }
        for (const { sessionId, offer } of offers) {
          await answerOffer(sessionId, offer)
        }
      }, 300)
    },
    { secret, hostKey, adpcmFrame: ADPCM_FRAME, languages },
  )
}

for (const [name, room, hostKey] of [
  ['a hosted room', ROOM, HOST_KEY],
  ['a released app’s room', OLD_ROOM, null],
] as const) {
  test(`a listener joins ${name} with the link and hears the host`, async ({
    browser,
  }) => {
    const host = await browser.newPage()
    await hostRoom(host, room, hostKey)

    const listener = await browser.newPage()
    await recordIceServers(listener)
    await listener.goto(`${SIGNALING_RELAY_URL}/listen/${room}`)
    await listener.getByRole('button', { name: 'Join' }).click()
    await expect(listener.locator('#statusText')).toHaveText('Connected', {
      timeout: 20_000,
    })
    // One language: the page picks it, and the host's text arrives.
    await expect(listener.locator('.transcript-line')).toHaveText(
      'Grace and peace',
    )
    // The relay's TURN server, only for a hosted room it has open.
    const turn = await turnServersOf(listener)
    expect(turn.map((server) => server.urls)).toEqual(
      hostKey ? [[TURN_ENV.TURN_URLS]] : [],
    )
    // It asked for ADPCM audio, and played the frame it got.
    await expect(listener.locator('#volumeWrap')).toHaveAttribute(
      'data-audio-frames',
      '1',
    )

    await host.close()
    await listener.close()
  })
}

test('a hosted room’s link alone cannot act as the host', async ({
  browser,
}) => {
  const host = await browser.newPage()
  await hostRoom(host, ROOM, HOST_KEY)

  const listener = await browser.newPage()
  await listener.goto(`${SIGNALING_RELAY_URL}/listen/${ROOM}`)
  const statuses = await listener.evaluate(async (secret) => {
    const post = (path: string, body: unknown, authorization?: string) =>
      fetch(path, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authorization ? { authorization } : {}),
        },
        body: JSON.stringify(body),
      })
    const sessionId = crypto.randomUUID()
    return {
      unregister: (await post('/signal/unregister', { secret })).status,
      offers: (await fetch(`/signal/${secret}/offers`)).status,
      answer: (
        await post(`/signal/${secret}/answer`, { sessionId, answer: 'v=0' })
      ).status,
      takeOver: (
        await post(
          '/signal/register',
          { secret },
          'Bearer someone-elses-key-0123456789abcdefghij',
        )
      ).status,
      stillOpen: (await (await fetch(`/signal/${secret}/check`)).json()).active,
    }
  }, ROOM)
  expect(statuses).toEqual({
    unregister: 401,
    offers: 401,
    answer: 401,
    takeOver: 401,
    stillOpen: true,
  })

  await host.close()
  await listener.close()
})

test('the listener names each language in its own words, with no code', async ({
  browser,
}) => {
  const host = await browser.newPage()
  await hostRoom(host, ROOM, HOST_KEY, ['en', 'hu', 'uk'])

  const listener = await browser.newPage()
  await listener.goto(`${SIGNALING_RELAY_URL}/listen/${ROOM}`)
  await listener.getByRole('button', { name: 'Join' }).click()
  // A guest finds their language whatever their phone's: never "UK",
  // which reads as the United Kingdom.
  await expect(listener.locator('#langList button')).toHaveText(
    ['English', 'Magyar', 'Українська'],
    { timeout: 20_000 },
  )

  await host.close()
  await listener.close()
})
