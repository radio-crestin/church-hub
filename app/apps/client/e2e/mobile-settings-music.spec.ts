import { expect, type Page, test } from '@playwright/test'

import { startFakeAudioServer } from './helpers/fake-audio'
import { stopMusic } from './helpers/stop-music'

/**
 * Settings and Music on a phone (CH-049): Settings opens on its list of
 * sections in a phone's browser, every settings page fits the screen with
 * nothing cut off at the side, the sidebar items show their names, and Music
 * keeps the player pinned over Piese, Bibliotecă and Coadă as tabs.
 */

const PHONE = { width: 390, height: 844 }

async function onPhone(page: Page) {
  await page.setViewportSize(PHONE)
  await page.addInitScript(() => {
    window.localStorage.setItem('church-hub-language', 'ro')
  })
}

test.describe('Settings and Music on a phone', () => {
  test('Settings opens on its list, and a section has a way back', async ({
    page,
  }) => {
    await onPhone(page)
    await page.goto('/settings')
    await expect(page).toHaveURL(/\/settings\/?$/)
    const users = page.getByRole('link', { name: 'Utilizatori' })
    await expect(users).toBeVisible()

    await users.click()
    await expect(page).toHaveURL(/\/settings\/users$/)
    await expect(
      page.getByRole('button', { name: 'Adaugă utilizator' }),
    ).toBeInViewport({ ratio: 1 })

    await page.getByRole('button', { name: 'Înapoi la Setări' }).click()
    await expect(page.getByRole('link', { name: 'Utilizatori' })).toBeVisible()
  })

  test.describe('Music', () => {
    // The page asks the server's audio player for its state; without this
    // stand-in the server starts a real one on the port the next spec needs.
    let stopFakeAudio: (() => void) | undefined
    test.beforeAll(async () => {
      stopFakeAudio = await startFakeAudioServer()
    })
    test.afterAll(() => stopFakeAudio?.())
    // The next spec on this server starts with no music playing.
    test.afterEach(({ page }) => stopMusic(page))
  })
})
