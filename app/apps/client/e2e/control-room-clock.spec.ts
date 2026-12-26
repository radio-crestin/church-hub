import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The operators read the time from the Control Room, also where the church
 * hid the clock on the projected screen: it has a large one of its own, in
 * its header and never in the preview, which shows the screen's clock only
 * where the projector does. The screen's settings are rewritten in the
 * browser only, so nothing here changes the real screens.
 */

const NOW = new Date('2026-12-24T19:15:30')

for (const { hidden, inPreview } of [
  { hidden: true, inPreview: 0 },
  { hidden: false, inPreview: 1 },
]) {
  test(`the Control Room shows the time while the screen's clock is ${hidden ? 'hidden' : 'on'}`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(NOW)
    await page.route(/\/api\/screens\/\d+$/, async (route) => {
      if (route.request().method() !== 'GET') return route.continue()
      const response = await route.fetch()
      const body = await response.json()
      body.data.globalSettings.clockConfig.hidden = hidden
      for (const config of Object.values(
        body.data.contentConfigs as Record<string, { clockEnabled?: boolean }>,
      )) {
        config.clockEnabled = true
      }
      await route.fulfill({ response, json: body })
    })
    await page.goto('/present')

    await expect(page.getByTestId('control-room-clock')).toHaveText('19:15')
    const preview = page.getByTestId('live-preview')
    await expect(preview).toBeVisible({ timeout: 15000 })
    await expect(preview).not.toHaveAttribute('data-app-pending')
    // As read: the renderer keeps a hidden copy of each text to measure it
    await expect
      .poll(async () => (await preview.innerText()).split('19:15').length - 1)
      .toBe(inPreview)
  })
}

test("in the app's own window size, the clock pushes no live control out of view", async ({
  page,
  request,
}) => {
  // As tauri.conf.json opens it, in the longer of the two languages.
  await page.setViewportSize({ width: 1200, height: 800 })
  await setAppLanguage(page, 'ro')
  const song = await request.post('/api/songs', {
    data: {
      title: `E2E ceas ${Date.now()}`,
      slides: [1, 2].map((verse) => ({
        content: `<p>Strofa ${verse}</p>`,
        sortOrder: verse,
      })),
    },
  })
  const songId = (await song.json()).data.id as number
  try {
    const shown = await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    expect(shown.ok(), await shown.text()).toBeTruthy()
    await page.goto('/present')

    await expect(page.getByTestId('control-room-clock')).toBeVisible()
    for (const name of [/^Ascunde/, /^Anterior/, /^Următor/]) {
      await expect(
        page.getByTestId('control-room-panel').getByRole('button', { name }),
      ).toBeInViewport({ ratio: 1 })
    }
  } finally {
    await request.post('/api/presentation/clear')
    await request.delete(`/api/songs/${songId}`)
  }
})
