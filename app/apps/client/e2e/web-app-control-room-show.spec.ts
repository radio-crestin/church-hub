import { type BrowserContext, expect, type Page, test } from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import { pageApi, waitForApp } from './helpers/web-app'

/**
 * The web app's control room, as a guest on the server the tab runs itself:
 * a new church's projection has nothing to hide, Escape in the sidebar's
 * account menu only closes the menu, and Show brings back what Escape or
 * Hide took off. The desktop's own: control-room-show-after-hide.spec.ts.
 */

const HIDE = /^(hide|ascunde)/i
const SHOW = /^(show|afișează)/i

const publicApp = new PublicAppServer()
/** One guest, kept across the tests: its server keeps the song. */
let guest: BrowserContext
let page: Page
let songId = 0

const panel = () => page.getByTestId('control-room-panel')
const lamp = () => page.getByTestId('control-room-live')

async function isHidden() {
  const state = await pageApi(page, 'GET', '/api/presentation/state')
  return (state.json?.data as { isHidden: boolean }).isHidden
}

async function presentSong() {
  const shown = await pageApi(
    page,
    'POST',
    '/api/presentation/temporary-song',
    {
      songId,
      slideIndex: 0,
    },
  )
  expect(shown.status).toBe(200)
  await expect(lamp()).toHaveAttribute('data-live', 'true')
}

test.describe('The web app’s control room: Show after Hide', () => {
  test.beforeAll(async ({ browser }) => {
    // The public app's build (the whole app and its server) takes a while.
    test.setTimeout(300_000)
    await publicApp.start()
    guest = await browser.newContext()
    page = await guest.newPage()
    await page.goto(`${publicApp.url}/present`)
    await waitForApp(page)
    const song = await pageApi(page, 'POST', '/api/songs', {
      title: `E2E Web Show After Hide ${Date.now()}`,
      slides: [{ content: 'First slide', sortOrder: 0 }],
    })
    expect(song.status).toBe(201)
    songId = (song.json?.data as { id: number }).id
  })

  test.afterAll(async () => {
    await guest?.close()
    await publicApp.stop()
  })

  test('a new church’s projection has nothing to hide: Show stays off, Escape or not', async () => {
    await expect(lamp()).toHaveAttribute('data-live', 'false')
    expect(await isHidden()).toBe(false)
    await expect(panel().getByRole('button', { name: HIDE })).toHaveCount(0)
    await expect(panel().getByRole('button', { name: SHOW })).toBeDisabled()

    await page.keyboard.press('Escape')
    await expect.poll(isHidden).toBe(true)
    await expect(panel().getByRole('button', { name: SHOW })).toBeDisabled()
  })

  test('Escape in the account menu closes the menu and keeps the song on', async () => {
    await presentSong()
    await page.getByRole('button', { name: /^(account|cont)$/i }).click()
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await page.waitForTimeout(500)
    expect(await isHidden()).toBe(false)
    await expect(lamp()).toHaveAttribute('data-live', 'true')
  })

  test('Show brings back the song Escape or Hide took off', async () => {
    await presentSong()
    await page.keyboard.press('Escape')
    await expect(lamp()).toHaveAttribute('data-live', 'false')
    await panel().getByRole('button', { name: SHOW }).click()
    await expect(lamp()).toHaveAttribute('data-live', 'true')

    await panel().getByRole('button', { name: HIDE }).click()
    await expect(lamp()).toHaveAttribute('data-live', 'false')
    await panel().getByRole('button', { name: SHOW }).click()
    await expect(lamp()).toHaveAttribute('data-live', 'true')
  })
})
