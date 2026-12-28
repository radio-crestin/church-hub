import { expect, type Page, test } from '@playwright/test'

import { selectAction } from './helpers/actions-menu'
import { setMixingPane } from './helpers/mixing-panes'
import { openMixingTab } from './helpers/mixing-tabs'
import { PublicAppServer } from './helpers/public-app'
import { pageApi, waitForApp } from './helpers/web-app'

/**
 * Mixing in the landing page's demo (`/demo`): the web app's own server, in
 * the browser, runs the demo mixer (a simulated X32) with its scene kept in
 * memory (memorySceneStores, the browser's createDriver). Its strips and
 * meters show, a fader and a mute reach it and read back, Changes undoes a
 * move, and the scene outlives a disconnect within the page's life (a file
 * store, which a browser hasn't, would start it over from the demo band).
 * Nothing logs an error about the scene or files.
 */

const publicApp = new PublicAppServer()

const LEAD_VOX = 'ch/13'

interface Strip {
  id: string
  on: boolean
  level: number
}

async function leadVox(page: Page): Promise<Strip> {
  const { status, json } = await pageApi(page, 'GET', '/api/mixing/state')
  expect(status).toBe(200)
  const { channels } = json?.data as { channels: Strip[] }
  return channels.find((strip) => strip.id === LEAD_VOX) as Strip
}

async function newestChange(page: Page) {
  const { json } = await pageApi(page, 'GET', '/api/mixing/changes?limit=1')
  const { changes } = json?.data as {
    changes: { id: number; change: unknown }[]
  }
  return changes[0] ?? { id: 0, change: null }
}

/** A canvas's pixels, to tell whether a meter is drawn and moving. */
async function pixels(page: Page, testId: string): Promise<string> {
  return page.getByTestId(testId).evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const { data } = canvas
      .getContext('2d')!
      .getImageData(0, 0, canvas.width, canvas.height)
    return Array.from(data).join(',')
  })
}

/** How many pixels differ from the canvas's background: 0 for a blank meter. */
async function ink(page: Page, testId: string): Promise<number> {
  const data = (await pixels(page, testId)).split(',')
  const counts = new Map<string, number>()
  for (let at = 0; at < data.length; at += 4) {
    const key = data.slice(at, at + 4).join(',')
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return data.length / 4 - Math.max(...counts.values())
}

test.describe
  .serial('Mixing in the landing page’s demo', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    test('the demo mixer shows its strips and meters, takes a fader and a mute, undoes from Changes and keeps its scene across a reconnect', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        locale: 'en-US',
      })
      const page = await context.newPage()
      const logged: string[] = []
      const note =
        (where: string) => (message: { type(): string; text(): string }) =>
          logged.push(`${where} ${message.type()}: ${message.text()}`)
      page.on('console', note('page'))
      page.on('worker', (worker) => worker.on('console', note('worker')))
      page.on('pageerror', (error) =>
        logged.push(`page error: ${error.message}`),
      )

      await page.goto(`${publicApp.url}/demo?lang=en&theme=light`)
      await waitForApp(page)

      // The demo connects its mixer as it starts (seedDemo).
      await page
        .getByTestId('main-sidebar')
        .getByTestId('sidebar-link-mixing')
        .click()
      await expect(page.getByTestId('mixing-page')).toBeVisible()
      const badge = page.getByTestId('mixing-console-badge')
      await expect(badge).toHaveAttribute('data-state', 'connected', {
        timeout: 30_000,
      })
      await expect(badge).toContainText('demo')

      // The demo band's strips, and meters that move.
      await expect(page.getByTestId('mixing-strip-ch/01')).toContainText('Kick')
      await expect(page.getByTestId(`mixing-strip-${LEAD_VOX}`)).toContainText(
        'Lead Vox',
      )
      await expect(page.getByTestId('mixing-strip-main/st')).toBeVisible()
      const meter = `mixing-meter-${LEAD_VOX}`
      await expect.poll(() => ink(page, meter)).toBeGreaterThan(0)
      const frame = await pixels(page, meter)
      await expect.poll(() => pixels(page, meter)).not.toBe(frame)

      // A fader: three steps down reach the mixer and read back.
      const before = await leadVox(page)
      const fader = page.getByTestId(`mixing-strip-${LEAD_VOX}-fader`)
      await fader.focus()
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
      const lowered = before.level - 3
      await expect
        .poll(async () => (await leadVox(page)).level)
        .toBeCloseTo(lowered, 0)
      await expect(
        page.getByTestId(`mixing-strip-${LEAD_VOX}-level`),
      ).toHaveText(`${lowered.toFixed(1)} dB`)

      // A mute, then its undo from Changes.
      const lastId = (await newestChange(page)).id
      const mute = page.getByTestId(`mixing-strip-${LEAD_VOX}-mute`)
      await mute.click()
      await expect(mute).toHaveAttribute('aria-pressed', String(before.on))
      await expect.poll(async () => (await leadVox(page)).on).toBe(!before.on)
      let changeId = 0
      await expect
        .poll(async () => {
          const newest = await newestChange(page)
          changeId = newest.id
          return newest.id > lastId ? newest.change : null
        })
        .toEqual({
          target: { kind: 'channel', number: 13 },
          param: 'on',
          value: !before.on,
        })
      await setMixingPane(page, 'changes', true)
      const row = page
        .getByTestId('mixing-changes')
        .getByTestId(`mixing-change-${changeId}`)
      await expect(row).toContainText(before.on ? 'On → Muted' : 'Muted → On')
      await row.getByRole('button', { name: /^Undo the change/ }).click()
      await expect.poll(async () => (await leadVox(page)).on).toBe(before.on)
      await expect(row).toContainText('Undone')
      await expect(mute).toHaveAttribute('aria-pressed', String(!before.on))

      // Disconnected and connected again, the mixer has the scene it had.
      await selectAction(page, 'mixing-actions-menu', 'mixing-open-settings')
      await page.getByTestId('settings-overview-devices').click()
      await page
        .getByTestId('mixers-list')
        .locator('[data-active=true]')
        .getByRole('link')
        .click()
      const connection = page.getByTestId('mixer-connection')
      await page.getByTestId('mixer-connection-button').click()
      await expect(connection).toContainText('Not in use')
      await page.getByTestId('mixer-connection-button').click()
      await expect(connection).toContainText('Connected')
      expect(await leadVox(page)).toMatchObject({
        on: before.on,
        level: expect.closeTo(lowered, 0),
      })
      await openMixingTab(page, 'mixer')
      await expect(
        page.getByTestId(`mixing-strip-${LEAD_VOX}-level`),
      ).toHaveText(`${lowered.toFixed(1)} dB`)

      // Its scene was in memory, not in a file a browser doesn't have: no
      // error about either, from the page or its server's worker.
      const errors = logged.filter((line) => /error/i.test(line))
      expect(errors.filter((line) => /scene|\bfs\b/i.test(line))).toEqual([])
      await context.close()
    })
  })
