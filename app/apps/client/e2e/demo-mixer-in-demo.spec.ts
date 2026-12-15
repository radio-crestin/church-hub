import { expect, test } from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import { pageApi, waitForApp } from './helpers/web-app'

/**
 * The landing's demo (`/demo`, features/demo) runs Mixing on the demo mixer,
 * simulated in its browser server: Mixing opens connected, its faders and
 * mutes work at once, and it says it is the demo. A search of the network
 * for a real mixer stays the church computer's.
 */

const publicApp = new PublicAppServer()
const SINGER = 'ch/03'

interface Strip {
  id: string
  name: string
  on: boolean
  level: number
}

test.describe
  .serial('The demo mixer in the landing’s demo', () => {
    test.setTimeout(300_000)

    test.beforeAll(async () => {
      // The public app's build (the whole app and its server) takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    test('Mixing opens connected to the demo mixer, and its faders and mutes work', async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      })
      const page = await context.newPage()
      await page.goto(`${publicApp.url}/demo?lang=en`)
      await waitForApp(page)

      const status = await pageApi(page, 'GET', '/api/mixing/status')
      expect(status.json?.data).toMatchObject({
        state: 'connected',
        console: { kind: 'practice', model: 'X32 (demo)' },
      })
      // Never the network: the search for a real mixer needs the PC.
      const search = await pageApi(page, 'POST', '/api/mixing/discover', {})
      expect(search.status).toBe(503)

      await page
        .getByTestId('main-sidebar')
        .getByTestId('sidebar-link-mixing')
        .click()
      await expect(page.getByTestId('mixing-page')).toBeVisible()
      await expect(page.getByTestId(`mixing-strip-${SINGER}`)).toContainText(
        'Voce 1',
      )

      const strip = async () => {
        const state = await pageApi(page, 'GET', '/api/mixing/state')
        const { channels } = state.json?.data as { channels: Strip[] }
        return channels.find((channel) => channel.id === SINGER) as Strip
      }
      const before = await strip()
      await page.getByTestId(`mixing-strip-${SINGER}-fader`).focus()
      await page.keyboard.press('ArrowDown')
      await expect
        .poll(async () => (await strip()).level)
        .toBeCloseTo(before.level - 1, 0)
      await expect(page.getByTestId(`mixing-strip-${SINGER}-level`)).toHaveText(
        `${(before.level - 1).toFixed(1)} dB`,
      )

      await page.getByTestId(`mixing-strip-${SINGER}-mute`).click()
      await expect.poll(async () => (await strip()).on).toBe(!before.on)

      // The Mixer names the mixer its changes reach.
      await page.getByTestId('mixing-tab-mixer').click()
      await expect(page.getByTestId('mixing-console-name')).toHaveText(
        'Demo mixer (X32)',
      )
      await context.close()
    })
  })
