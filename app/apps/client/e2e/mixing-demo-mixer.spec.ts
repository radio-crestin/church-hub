import { dirname, join } from 'node:path'
import { fileSceneStores, MockDriver } from '@church-hub/mixer-osc'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * The demo mixer on the Mixing page: an X32 simulated in the server, with a
 * church's channels, for trying Mixing without a console. The empty page
 * and Setup offer it, it says everywhere that it is the demo, its faders and
 * mutes reach the simulated console, and disconnecting returns to normal.
 */

const SINGER = 'ch/03'

/** What the simulated console itself holds (its scene next to the test database). */
async function onTheConsole(address: string): Promise<string | number> {
  const desk = new MockDriver(
    fileSceneStores(join(dirname(TEST_DB_PATH), 'mixing', 'mock')),
  )
  await desk.connect({ ip: 'demo', port: 0 })
  try {
    return (await desk.getParameter(address)).value
  } finally {
    await desk.disconnect()
  }
}

async function singer(request: APIRequestContext) {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  const { channels } = (await res.json()).data as {
    channels: { id: string; on: boolean; level: number }[]
  }
  return channels.find((strip) => strip.id === SINGER) as {
    on: boolean
    level: number
  }
}

test.describe('Mixing: the demo mixer', () => {
  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('the empty page connects it; it says it is the demo; its console takes a fader and a mute; Disconnect returns to normal', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await request.post('/api/mixing/disconnect')
    await page.goto('/mixing')
    const bar = page.getByTestId('mixing-state-bar')
    await expect(bar).toHaveAttribute('data-state', 'disconnected')

    await page.getByTestId('mixing-empty-try-demo').click()
    await expect(bar).toHaveAttribute('data-state', 'connected')
    await expect(bar).toContainText('Demo mixer (X32)')
    await expect(page.getByTestId(`mixing-strip-${SINGER}`)).toContainText(
      'Voce 1',
    )
    await expect(page.getByTestId('mixing-strip-ch/01')).toContainText('Pastor')

    const before = await singer(request)
    try {
      const fader = page.getByTestId(`mixing-strip-${SINGER}-fader`)
      await fader.focus()
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      await expect
        .poll(async () => Number(await onTheConsole(`/${SINGER}/mix/fader`)))
        .toBeCloseTo(before.level - 2, 0)

      await page.getByTestId(`mixing-strip-${SINGER}-mute`).click()
      await expect
        .poll(() => onTheConsole(`/${SINGER}/mix/on`))
        .toBe(before.on ? 'OFF' : 'ON')
    } finally {
      await request.post('/api/mixing/apply', {
        data: {
          changes: [
            {
              target: { kind: 'channel', number: 3 },
              param: 'on',
              value: before.on,
            },
            {
              target: { kind: 'channel', number: 3 },
              param: 'level',
              value: before.level,
            },
          ],
        },
      })
    }

    // Setup names it and says nothing reaches the real sound.
    await page.getByTestId('mixing-tab-setup').click()
    const current = page.getByTestId('mixing-current-console')
    await expect(current).toContainText('Demo mixer (X32)')
    await expect(current).toContainText(
      'Simulated: nothing you change here reaches the real sound.',
    )
    await expect(page.getByTestId('mixing-demo-option')).toHaveCount(0)

    await page.getByTestId('mixing-disconnect').click()
    await expect(bar).toHaveAttribute('data-state', 'disconnected')
    await expect(bar).not.toContainText('Demo mixer')
    await expect(page.getByTestId('mixing-demo-option')).toContainText(
      'No mixer here? Try a simulated X32 with a church’s channels.',
    )
  })

  test('Setup offers it under the ways to a real mixer, in Romanian too', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'ro')
    await request.post('/api/mixing/disconnect')
    await page.goto('/mixing?tab=setup')
    const option = page.getByTestId('mixing-demo-option')
    await expect(option).toContainText(
      'Nu ai un mixer la îndemână? Încearcă un X32 simulat, cu canalele unei biserici.',
    )
    // Under the cards that find or address a real one.
    const addressBox = await page
      .getByTestId('mixing-find-consoles')
      .boundingBox()
    const optionBox = await option.boundingBox()
    expect(optionBox?.y).toBeGreaterThan(addressBox?.y ?? Infinity)

    await page.getByTestId('mixing-try-demo').click()
    const bar = page.getByTestId('mixing-state-bar')
    await expect(bar).toHaveAttribute('data-state', 'connected')
    await expect(bar).toContainText('Mixer demo (X32)')
    await expect(page.getByTestId('mixing-current-console')).toContainText(
      'Simulat: nimic din ce schimbi aici nu ajunge la sunetul real.',
    )
  })
})
