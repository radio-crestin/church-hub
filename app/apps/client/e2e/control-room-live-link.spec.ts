import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The Control Room's "Share", step by step: a screen to watch live, then its
 * link, which can take the screen's place as a QR code until the link is
 * revoked.
 */

interface Share {
  id: string
  screenId: number
  url: string
  expiresAt: number | null
}

async function linksOf(request: APIRequestContext, screenId: number) {
  const response = await request.get(`/api/shared-screens?screenId=${screenId}`)
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data as Share[]
}

async function presentSong(request: APIRequestContext, line: string) {
  const song = await request.post('/api/songs', {
    data: {
      title: `E2E Share QR ${Date.now()} ${Math.random()}`,
      slides: [{ content: `<p>${line}</p>`, sortOrder: 0 }],
    },
  })
  expect(song.ok()).toBeTruthy()
  const songId = (await song.json()).data.id as number
  const shown = await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
  expect(shown.ok()).toBeTruthy()
}

/** The share dialog, from the Control Room, on its screen step with `screenId` picked. */
async function shareScreenStep(page: Page, screenId: number) {
  await page.goto('/present')
  await page.getByTestId('control-room-share-live').click()
  const modal = page.getByTestId('share-dialog')
  await modal.getByTestId('share-kind-screen').click()
  const option = modal.locator(
    `[data-testid="share-screen-option"][data-screen-id="${screenId}"]`,
  )
  await option.click()
  await expect(option.getByRole('radio')).toBeChecked()
  return modal
}

test.describe('Control Room live link', () => {
  let stage: { id: number; name: string }

  test.beforeEach(async ({ request }) => {
    const response = await request.post('/api/screens', {
      data: {
        name: `E2E Live Link Stage ${Date.now()}`,
        type: 'stage',
        width: 1000,
        height: 1000,
      },
    })
    expect(response.ok()).toBeTruthy()
    stage = (await response.json()).data
  })

  test.afterEach(async ({ request }) => {
    await request.put('/api/shared-screens/qr', {
      data: { screenId: stage.id, shown: false },
    })
    for (const link of await linksOf(request, stage.id)) {
      await request.delete(`/api/shared-screens/${link.id}`)
    }
    await request.delete(`/api/screens/${stage.id}`)
    // A song left on the screens would open on the songs page of every
    // later spec on this worker's server.
    await request.post('/api/presentation/clear-temporary')
  })

  test('puts the QR code of a link made in the dialog on the screen, hidden or not, until turned off; it goes when its link is revoked, and needs a link to show', async ({
    page,
    context,
    request,
  }) => {
    await test.step('the QR code goes when its link is revoked, and needs a link to show', async () => {
      const none = await request.put('/api/shared-screens/qr', {
        data: { screenId: stage.id, shown: true },
      })
      expect(none.status()).toBe(409)

      const made = await request.post('/api/shared-screens', {
        data: { screenId: stage.id, expiresInHours: null, followHidden: true },
      })
      const link = (await made.json()).data as Share
      const shown = await request.put('/api/shared-screens/qr', {
        data: { screenId: stage.id, shown: true },
      })
      expect((await shown.json()).data.url).toBe(link.url)
      const state = async () =>
        (await (await request.get('/api/presentation/state')).json()).data as {
          shareQr?: Record<string, string>
        }
      expect((await state()).shareQr?.[stage.id]).toBe(link.url)

      await request.delete(`/api/shared-screens/${link.id}`)
      await expect
        .poll(async () => (await state()).shareQr?.[stage.id] ?? null)
        .toBeNull()
    })
    await test.step('puts the QR code of the newest link on the screen, hidden or not, until turned off, from the screen step too', async () => {
      const line = `Before the QR ${Date.now()}`
      await presentSong(request, line)
      const screen = await context.newPage()
      await setAppLanguage(screen, 'en')
      await screen.goto(`/screen/${stage.id}`)
      await expect(screen.getByText(line).last()).toBeVisible()

      await setAppLanguage(page, 'en')
      const modal = await shareScreenStep(page, stage.id)
      await modal.getByTestId('share-screen-create').click()
      const url = await modal.getByTestId('share-screen-url').inputValue()

      const toggle = modal.getByTestId('share-screen-qr-toggle')
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'true')

      const qr = screen.getByTestId('screen-share-qr')
      await expect(qr).toBeVisible()
      await expect(qr).toHaveAttribute('data-url', url)
      await expect(qr.getByRole('img')).toBeVisible()
      await expect(qr).toContainText('Scan to follow live')

      // Hiding the slide leaves the QR code up.
      await request.post('/api/presentation/clear')
      await expect(qr).toBeVisible()
      await request.post('/api/presentation/show')

      // Done, and later: picking the screen again offers to take it off.
      await modal.getByTestId('share-done').click()
      await expect(modal).toBeHidden()
      await expect(qr).toBeVisible()
      const again = await shareScreenStep(page, stage.id)
      const stepToggle = again.getByTestId('share-screen-qr-toggle')
      await expect(stepToggle).toHaveAttribute('aria-checked', 'true')
      await stepToggle.click()
      await expect(stepToggle).toHaveAttribute('aria-checked', 'false')
      await expect(screen.getByTestId('screen-share-qr')).toHaveCount(0)
      await expect(screen.getByText(line).last()).toBeVisible()
      await screen.close()
    })
  })
})
