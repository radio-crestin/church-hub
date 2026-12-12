import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { PUBLIC_APP_URL } from '../playwright.config'

/**
 * The Control Room's "Share": a link to any screen, of any type, not only
 * the one the preview mirrors, that anyone can watch with; every link opens
 * in a new tab, the panel pops out into a window of its own, and the newest
 * link can take the screen's place as a QR code.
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

  test('reads "Share", and "Distribuie" in Romanian, apart from projecting this screen', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/present')
    await expect(page.getByTestId('control-room-share-live')).toHaveText(
      'Share',
    )
    await expect(
      page.getByRole('button', { name: 'Project my screen' }),
    ).toBeVisible()

    await setAppLanguage(page, 'ro')
    await page.goto('/present')
    await expect(page.getByTestId('control-room-share-live')).toHaveText(
      'Distribuie',
    )
    await expect(
      page.getByRole('button', { name: 'Proiectează ecranul meu' }),
    ).toBeVisible()
  })

  test('shares any screen type, until revoked by default, and opens its link in a new tab', async ({
    page,
    context,
    request,
  }) => {
    // The viewer page itself is not under test here: answer it with a stub.
    await context.route(`${PUBLIC_APP_URL}/**`, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<p>viewer</p>' }),
    )
    await setAppLanguage(page, 'en')
    await page.goto('/present')
    await page.getByTestId('control-room-share-live').click()
    const modal = page.getByTestId('share-screen-modal')
    await expect(modal).toBeVisible()

    // Every screen is offered, each named with its type.
    const choice = modal.getByTestId('share-screen-choice')
    const screens = (await (await request.get('/api/screens')).json()).data as {
      id: number
    }[]
    await expect(choice.locator('option')).toHaveCount(screens.length)
    await expect(choice.locator(`option[value="${stage.id}"]`)).toHaveText(
      `${stage.name} · Stage screen`,
    )

    await choice.selectOption(String(stage.id))
    await expect(modal.getByRole('heading', { level: 2 })).toContainText(
      stage.name,
    )
    await expect(modal.getByTestId('share-screen-expiry')).toHaveValue('never')
    await modal.getByTestId('share-screen-create').click()
    const url = await modal.getByTestId('share-screen-url').inputValue()

    const [link] = await linksOf(request, stage.id)
    expect(link?.url).toBe(url)
    expect(link?.expiresAt).toBeNull()
    await expect(modal.getByTestId('share-screen-link')).toContainText(
      'Doesn’t expire',
    )

    const [tab] = await Promise.all([
      context.waitForEvent('page'),
      modal.getByTestId('share-screen-open').first().click(),
    ])
    await tab.waitForLoadState()
    expect(tab.url()).toBe(url)
    await tab.close()
  })

  test('pops out into a window of its own, for the screen picked', async ({
    page,
    context,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/present')
    await page.getByTestId('control-room-share-live').click()
    const modal = page.getByTestId('share-screen-modal')
    await modal
      .getByTestId('share-screen-choice')
      .selectOption(String(stage.id))

    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      modal.getByTestId('share-screen-pop-out').click(),
    ])
    await expect(modal).toBeHidden()
    await popup.waitForLoadState()
    expect(new URL(popup.url()).pathname).toMatch(
      new RegExp(`/share-screen/${stage.id}$`),
    )
    const panel = popup.getByTestId('share-screen-window')
    await expect(panel.getByRole('heading', { level: 2 })).toContainText(
      stage.name,
    )
    // The window has the panel alone: no sidebar.
    await expect(popup.getByRole('navigation')).toHaveCount(0)

    // It shares from there like the dialog does.
    await panel.getByTestId('share-screen-create').click()
    await expect(panel.getByTestId('share-screen-url')).toHaveValue(/\/watch#/)
    await popup.close()
  })

  test('puts the QR code of the newest link on the screen, hidden or not, until turned off', async ({
    page,
    context,
    request,
  }) => {
    const line = `Before the QR ${Date.now()}`
    await presentSong(request, line)
    const screen = await context.newPage()
    await setAppLanguage(screen, 'en')
    await screen.goto(`/screen/${stage.id}`)
    await expect(screen.getByText(line).last()).toBeVisible()

    await setAppLanguage(page, 'en')
    await page.goto('/present')
    await page.getByTestId('control-room-share-live').click()
    const modal = page.getByTestId('share-screen-modal')
    await modal
      .getByTestId('share-screen-choice')
      .selectOption(String(stage.id))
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

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(screen.getByTestId('screen-share-qr')).toHaveCount(0)
    await expect(screen.getByText(line).last()).toBeVisible()
    await screen.close()
  })

  test('the QR code goes when its link is revoked, and needs a link to show', async ({
    request,
  }) => {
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
})
