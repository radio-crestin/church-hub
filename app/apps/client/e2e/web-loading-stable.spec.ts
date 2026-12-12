import { randomUUID } from 'node:crypto'
import {
  type BrowserContextOptions,
  devices,
  expect,
  test,
} from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'

/**
 * The web app's loading, from the church picked on the sign-in page to
 * its pages: one status card that never moves. The sign-in page's card
 * (LoginPage, StartupCard) and the loading page's (index.html) sit in the
 * same place at the same size, the steps change only its words, nothing
 * shifts (CLS), and the loading page leaves only once the app drew its
 * page, never over a spinner of the app's own. Every frame is recorded.
 */

const STORE_LATENCY_MS = 150
const OWNER = {
  sub: 'google-loading-owner',
  email: 'loading.owner@example.com',
}
const MEMBER = {
  sub: 'google-loading-member',
  email: 'loading.member@example.com',
}
const CHURCH = `E2E Loading Church ${Date.now()}`

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

/** What one frame showed. */
interface Frame {
  /** Which card: the sign-in page's, the loading page's, or none. */
  card: 'login' | 'boot' | null
  box: [number, number, number, number] | null
  message: string
  /** The app's own wait (data-app-pending) visible with no loading page over it. */
  bareWait: boolean
  appDrawn: boolean
  /** The layout shift of this page so far, inputs aside. */
  cls: number
}

const memberUser = () => {
  const uuid = randomUUID()
  const now = Math.floor(Date.now() / 1000)
  return {
    type: 'user',
    uuid,
    op: 'upsert',
    author: null,
    baseVersion: 0,
    data: {
      uuid,
      name: 'E2E Singer',
      isActive: 1,
      isSuperAdmin: 0,
      roleUuid: null,
      email: MEMBER.email,
      permissions: ['songs.view', 'control_room.view', 'bible.view'],
      createdAt: now,
      updatedAt: now,
    },
  }
}

async function call(path: string, init: RequestInit & { token?: string }) {
  const response = await fetch(`${service.url}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.token && { Authorization: `Bearer ${init.token}` }),
    },
  })
  const body = await response.json()
  expect(response.ok, `${path}: ${JSON.stringify(body)}`).toBe(true)
  return body
}

/** Records every frame of every page the context loads (see Frame). */
function recordFrames() {
  const report = (window as unknown as Record<string, (f: unknown) => void>)
    .__loadingFrame
  let cls = 0
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as unknown as {
      value: number
      hadRecentInput: boolean
    }[]) {
      if (!entry.hadRecentInput) cls += entry.value
    }
  }).observe({ type: 'layout-shift', buffered: true })

  const boxOf = (el: Element) => {
    const r = el.getBoundingClientRect()
    return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10)
  }
  const visible = (el: Element | null): el is HTMLElement =>
    !!el && (el as HTMLElement).offsetParent !== null
  let last = ''
  const tick = () => {
    const overlay = document.getElementById('loading-screen')
    const bootCard = document.getElementById('loading-content')
    const loginCard = document.querySelector(
      '#app [data-testid="startup-card"]',
    )
    const card = overlay && visible(bootCard) ? bootCard : loginCard
    const pending = document.querySelector('#app [data-app-pending]')
    const frame = {
      card: !card ? null : card === bootCard ? 'boot' : 'login',
      box: card ? boxOf(card) : null,
      message:
        card?.querySelector('[role="status"]')?.textContent?.trim() ?? '',
      bareWait: !overlay && visible(pending),
      appDrawn: !!document.querySelector('#app nav, #app aside'),
      cls: Math.round(cls * 10000) / 10000,
    }
    const key = JSON.stringify(frame)
    if (key !== last) {
      last = key
      void report(frame)
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

const DEVICES: [string, BrowserContextOptions][] = [
  ['desktop', { viewport: { width: 1440, height: 900 } }],
  ['phone', devices['Pixel 7']],
]

test.describe('The web app loading after sign-in', () => {
  test.setTimeout(240_000)

  test.beforeAll(async () => {
    test.setTimeout(300_000)
    await s3.start()
    await google.start()
    await service.start(s3.endpoint, {
      ...google.serviceEnv,
      ALLOWED_ORIGINS: publicApp.url,
    })
    await publicApp.start()
    const registered = await call('/sync/churches', {
      method: 'POST',
      body: JSON.stringify({
        name: CHURCH,
        ownerTicket: mintOwnerTicket(OWNER),
      }),
    })
    await call(`/sync/churches/${registered.churchId}/changes`, {
      method: 'POST',
      token: registered.serverToken,
      body: JSON.stringify({ changes: [memberUser()] }),
    })
    s3.latencyMs = STORE_LATENCY_MS
  })

  test.afterAll(async () => {
    await publicApp.stop()
    await service.dispose()
    await google.stop()
    await s3.stop()
  })

  for (const [name, device] of DEVICES) {
    test(`on a ${name}, one card holds still from the church picked to the app`, async ({
      browser,
    }) => {
      google.account = MEMBER
      const context = await browser.newContext({ ...device, locale: 'en-US' })
      const frames: Frame[] = []
      let picked = false
      await context.exposeBinding('__loadingFrame', (_source, frame: Frame) => {
        if (picked) frames.push(frame)
      })
      await context.addInitScript(recordFrames)
      const page = await context.newPage()
      await page.goto(`${publicApp.url}/login`)
      await page.getByTestId('web-sign-in').click()
      const church = page
        .getByTestId('web-sign-in-church')
        .filter({ hasText: CHURCH })
      await church.waitFor()
      picked = true
      await church.click()
      await waitForApp(page)

      const cards = frames.filter((frame) => frame.card)
      const boxes = new Set(cards.map((frame) => JSON.stringify(frame.box)))
      const messages = [...new Set(cards.map((frame) => frame.message))]
      const bootCls = Math.max(
        0,
        ...frames.filter((f) => f.card === 'boot').map((f) => f.cls),
      )
      process.stdout.write(
        `\n${name}: card ${[...boxes].join(' | ')}; steps: ${messages.join(' → ')}; CLS while loading ${bootCls}, to the app shown ${frames.at(-1)?.cls}\n`,
      )
      test.info().annotations.push({
        type: `${name} loading`,
        description: `card ${[...boxes].join(' | ')}; CLS ${bootCls}`,
      })

      // The sign-in page's card, then the loading page's: one box.
      expect(cards.some((frame) => frame.card === 'login')).toBe(true)
      expect(cards.some((frame) => frame.card === 'boot')).toBe(true)
      expect([...boxes]).toHaveLength(1)
      // Its words go through the steps, in place.
      expect(messages[0]).toBe(`Opening ${CHURCH}…`)
      expect(messages).toContain('Looking for the church computer…')
      // Nothing moves while it loads.
      expect(bootCls).toBeLessThan(0.001)
      // From the card straight to the app: never the app's own spinner bare.
      expect(frames.filter((frame) => frame.bareWait)).toEqual([])
      expect(frames.at(-1)?.appDrawn).toBe(true)
      await context.close()
    })
  }
})
