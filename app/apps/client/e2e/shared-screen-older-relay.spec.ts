import { createServer, type Server } from 'node:http'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { escapeRegExp } from './helpers/escape-reg-exp'
import { forwardRequest } from './helpers/forward-request'
import { freePort } from './helpers/free-port'
import { PublicAppServer } from './helpers/public-app'
import { relayOnly, sharedScreenRoom } from './helpers/shared-screen-viewers'
import { startSignalingRelay } from './helpers/signaling-relay'
import { SERVER_BASE_URL, SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * A screen shared while its relay predates short links, as the hub's did
 * before it took them: development and review builds hand out links to
 * the hub too. The link keeps the long form every web app opens
 * (`#c=v1…&r=…&p=…`), and the screen shows through that relay. Once the
 * relay takes short channels, new links are short; earlier ones keep
 * their form.
 */

const publicApp = new PublicAppServer()

/**
 * The test server's relay (SIGNALING_RELAY_URL), passing every request on
 * to a real one; until `takesShortChannels`, it answers a short channel's
 * every call as a relay before short links did (its channel pattern was v1
 * only).
 */
class OlderRelay {
  takesShortChannels = false
  private server: Server | undefined
  private stopRelay: () => Promise<void> = async () => {}

  async start() {
    const relay = `http://127.0.0.1:${await freePort()}`
    this.stopRelay = await startSignalingRelay(
      relay,
      `${SERVER_BASE_URL},${publicApp.url}`,
    )
    const server = createServer((req, res) => {
      if (
        !this.takesShortChannels &&
        req.url?.startsWith('/shared-screens/v2')
      ) {
        res.writeHead(404, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'No such shared screen' }))
        return
      }
      void forwardRequest(relay, req, res)
    })
    this.server = server
    await new Promise<void>((resolve) =>
      server.listen(
        Number(new URL(SIGNALING_RELAY_URL).port),
        '127.0.0.1',
        resolve,
      ),
    )
  }

  async stop() {
    this.server?.closeAllConnections()
    await new Promise((resolve) => this.server?.close(resolve))
    await this.stopRelay()
  }
}

const relay = new OlderRelay()

async function firstScreenId(request: APIRequestContext): Promise<number> {
  const screens = (await (await request.get('/api/screens')).json()).data as {
    id: number
  }[]
  return screens[0].id
}

async function share(request: APIRequestContext) {
  const res = await request.post('/api/shared-screens', {
    data: {
      screenId: await firstScreenId(request),
      expiresInHours: 1,
      followHidden: true,
    },
  })
  expect(res.status()).toBe(201)
  return (await res.json()).data as { id: string; url: string }
}

const fragmentOf = (url: string) =>
  new URLSearchParams(new URL(url).hash.slice(1))

test.describe
  .serial('A screen shared on a relay before short links', () => {
    test.setTimeout(180_000)
    let longLink = { id: '', url: '' }

    test.beforeAll(async () => {
      test.setTimeout(400_000)
      await relay.start()
      await publicApp.start()
    })

    test.afterAll(async ({ request }) => {
      const links = (await (await request.get('/api/shared-screens')).json())
        .data as { id: string }[]
      for (const link of links) {
        await request.delete(`/api/shared-screens/${link.id}`)
      }
      await request.post('/api/presentation/clear-temporary')
      await publicApp.stop()
      await relay.stop()
    })

    test('gets the long link every web app opens, and shows through that relay', async ({
      request,
      browser,
    }) => {
      const line = `Older relay ${Date.now()}`
      const song = await request.post('/api/songs', {
        data: {
          title: `E2E ${line}`,
          slides: [{ content: `<p>${line}</p>`, sortOrder: 0 }],
        },
      })
      const songId = (await song.json()).data.id as number
      await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })

      longLink = await share(request)
      // As a web app before short links reads it: a v1 channel and the
      // relay (both required), and the PC's room for watching it directly.
      const fragment = fragmentOf(longLink.url)
      const channel = fragment.get('c') ?? ''
      expect(channel).toMatch(/^v1[\w-]{43}$/)
      expect(fragment.get('r')).toBe(SIGNALING_RELAY_URL)
      expect(fragment.get('p')).toBe(
        await sharedScreenRoom(SIGNALING_RELAY_URL, channel),
      )

      const context = await browser.newContext()
      await relayOnly(context)
      const viewer = await context.newPage()
      await viewer.goto(longLink.url)
      await expect(viewer.getByText(line, { exact: true }).last()).toBeVisible({
        timeout: 30_000,
      })
      await expect(viewer.getByTestId('shared-screen-viewer')).toHaveAttribute(
        'data-via',
        'relay',
      )
      await context.close()
    })

    test('once the relay takes short channels, a new link is short; the earlier one keeps its form', async ({
      request,
    }) => {
      relay.takesShortChannels = true
      const short = await share(request)
      expect(short.url).toMatch(
        new RegExp(
          `^${escapeRegExp(publicApp.url)}/watch#c=v2[\\w-]{22}&r=${escapeRegExp(encodeURIComponent(SIGNALING_RELAY_URL))}$`,
        ),
      )
      const listed = (await (await request.get('/api/shared-screens')).json())
        .data as { id: string; url: string }[]
      expect(listed.find((link) => link.id === longLink.id)?.url).toBe(
        longLink.url,
      )
    })
  })
