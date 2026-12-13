#!/usr/bin/env node
/**
 * Takes the landing's shot of a guest's phone on live translation's listener
 * page (churchhub-backend's /listen/<room>), reading the sermon in English.
 * The page is the relay's, the same in every theme and language of the
 * landing. A page here plays the church computer: it opens the room, offers
 * the languages live translation is set up for, and sends one line, the
 * English of the verse the sermon quotes (John 3:16, NLT, bundled).
 *
 *   # the relay, from churchhub-backend
 *   NODE_ENV=development PORT=23750 HOST=127.0.0.1 \
 *     ALLOWED_ORIGINS=http://127.0.0.1:23750 bun src/node/server.ts
 *   # then, in app/apps/client
 *   SCREENSHOT_RELAY_URL=http://127.0.0.1:23750 SCREENSHOT_OUT=<dir> \
 *     node scripts/listener-screenshots.ts
 */
import { join } from 'node:path'
import { type Browser, chromium, type Page } from '@playwright/test'

const RELAY_URL = process.env.SCREENSHOT_RELAY_URL ?? 'http://127.0.0.1:23750'
const OUT_DIR = process.env.SCREENSHOT_OUT
if (!OUT_DIR) throw new Error('SCREENSHOT_OUT is required')

/** A room as the released apps open it: 32 characters, no host key. */
const ROOM = 'landingshotroom0123456789abcdefg'
const LANGUAGES = ['en', 'hu', 'uk']
const LINE = 'For this is how God loved the world'

/** Opens the room as the church computer does, and answers every listener. */
async function hostRoom(page: Page) {
  await page.goto(`${RELAY_URL}/signal/${ROOM}/check`)
  await page.evaluate(
    async ({ room, languages, line }) => {
      const post = (path: string, body: unknown) =>
        fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
      const registered = await post('/signal/register', { secret: room })
      if (!registered.ok) throw new Error(`register: ${registered.status}`)

      const answer = async (sessionId: string, offer: string) => {
        const peer = new RTCPeerConnection()
        peer.ondatachannel = ({ channel }) => {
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
            if (JSON.parse(data).type !== 'select_language') return
            channel.send(JSON.stringify({ type: 'text', text: line }))
          }
        }
        await peer.setRemoteDescription({ type: 'offer', sdp: offer })
        await peer.setLocalDescription(await peer.createAnswer())
        await new Promise((resolve) => {
          peer.onicegatheringstatechange = () =>
            peer.iceGatheringState === 'complete' && resolve(null)
          setTimeout(resolve, 1500)
        })
        await post(`/signal/${room}/answer`, {
          sessionId,
          answer: peer.localDescription?.sdp,
        })
      }

      setInterval(async () => {
        const response = await fetch(`/signal/${room}/offers`)
        const { offers } = (await response.json()) as {
          offers: { sessionId: string; offer: string }[]
        }
        for (const { sessionId, offer } of offers) answer(sessionId, offer)
      }, 300)
    },
    { room: ROOM, languages: LANGUAGES, line: LINE },
  )
}

/** A guest's phone: the link opened, Join tapped, English chosen. */
async function listen(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  })
  const page = await context.newPage()
  await page.goto(`${RELAY_URL}/listen/${ROOM}`)
  await page.getByRole('button', { name: 'Join' }).click()
  await page.getByRole('button', { name: /English/ }).click()
  await page
    .locator('.transcript-line.visible')
    .filter({ hasText: LINE })
    .waitFor({ timeout: 20_000 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(OUT_DIR as string, 'listener.png') })
}

// Chromium hides host addresses behind mDNS names; connect by address.
const browser = await chromium.launch({
  args: ['--disable-features=WebRtcHideLocalIpsWithMdns'],
})
await hostRoom(await browser.newPage())
await listen(browser)
await browser.close()
process.stdout.write('✓ listener\n')
