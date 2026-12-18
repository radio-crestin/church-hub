// Temporary: screenshots and clips for T-317 / T-318's video. Never committed.
import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { addRoom, deleteRooms, openRoom } from './helpers/chat-api'

const OUT = process.env.SHOTS_DIR ?? '/tmp/shots'
const STAGE = process.env.SHOTS_STAGE ?? 'before'
const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]
const THEMES = ['light', 'dark'] as const

let songId: number

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ request }) => {
  const res = await request.post('/api/songs', {
    data: {
      title: 'Cât de mare ești Tu, Doamne, Creatorul cerului și al pământului',
      slides: Array.from({ length: 6 }, (_, i) => ({
        content: `<p>Strofa ${i + 1} rândul unu</p><p>rândul doi</p>`,
        sortOrder: i,
      })),
    },
  })
  songId = (await res.json()).data.id
  await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
})

test.afterAll(async ({ request }) => {
  await request.post('/api/presentation/clear-temporary').catch(() => {})
  await request.delete(`/api/songs/${songId}`).catch(() => {})
})

async function openBible(page: Page) {
  await page.goto('/bible')
  await page.getByRole('button', { name: 'Geneza', exact: true }).click()
  await page.getByRole('button', { name: '1', exact: true }).first().click()
  await expect(page.getByTestId('bible-verses-scroll')).toBeVisible()
}

for (const theme of THEMES) {
  for (const phone of PHONES) {
    test(`${STAGE} ${theme} ${phone.width}`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: phone,
        colorScheme: theme,
        deviceScaleFactor: 2,
      })
      const page = await context.newPage()
      await setAppLanguage(page, 'ro')
      await page.route('**/api/settings/app_settings/theme', (route) =>
        route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
      )
      await page.addInitScript((t) => {
        localStorage.setItem('church-hub-theme', t)
        localStorage.setItem('church-hub-theme-preference', t)
      }, theme)
      const name = `${STAGE}-${theme}-${phone.width}`
      await page.goto(`/songs/${songId}`)
      await expect(page.getByTestId('song-slide-0')).toBeVisible({
        timeout: 15000,
      })
      await page.waitForTimeout(500)
      await page.screenshot({ path: `${OUT}/${name}-song.png` })
      await openBible(page)
      await page.waitForTimeout(500)
      await page.screenshot({ path: `${OUT}/${name}-bible.png` })
      await context.close()
    })
  }
}

test(`${STAGE} chat composer focused`, async ({ browser, request }) => {
  const room = await addRoom(request, `Tineret ${Date.now()}`)
  const context = await browser.newContext({
    viewport: PHONES[0],
    deviceScaleFactor: 2,
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'ro')
  await page.goto('/chat')
  await openRoom(page, room.name)
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}/${STAGE}-chat.png` })
  await page.getByTestId('chat-composer').getByRole('textbox').focus()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/${STAGE}-chat-focused.png` })
  await context.close()
  await deleteRooms(request, [room])
})

/** Clips for the video, 390 wide, light. */
test(`${STAGE} clips`, async ({ browser, request }) => {
  const context = await browser.newContext({
    viewport: PHONES[0],
    deviceScaleFactor: 2,
    recordVideo: { dir: `${OUT}/raw-${STAGE}`, size: PHONES[0] },
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'ro')
  await page.goto('/songs')
  await page.waitForTimeout(1200)
  await page.goto(`/songs/${songId}`)
  await expect(page.getByTestId('song-slide-0')).toBeVisible()
  await page.waitForTimeout(2500)
  await page.getByTestId('song-back').click()
  await page.waitForTimeout(1500)
  await openBible(page)
  await page.waitForTimeout(2500)
  await page
    .getByTestId('bible-back')
    .click()
    .catch(() => {})
  await page.waitForTimeout(1500)
  const room = await addRoom(request, `Tineret ${Date.now()}`)
  await page.goto('/chat')
  await openRoom(page, room.name)
  await page.waitForTimeout(1500)
  await page.getByTestId('chat-composer').getByRole('textbox').click()
  await page.keyboard.type('Ne vedem la ora 10', { delay: 60 })
  await page.waitForTimeout(1500)
  await context.close()
  await deleteRooms(request, [room])
})

/** After: one clip per task, 390 wide, light. */
async function record(
  browser: import('@playwright/test').Browser,
  name: string,
  run: (page: Page) => Promise<void>,
) {
  const context = await browser.newContext({
    viewport: PHONES[0],
    deviceScaleFactor: 2,
    colorScheme: 'light',
    recordVideo: { dir: `${OUT}/raw-after-${name}`, size: PHONES[0] },
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'ro')
  await page.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: 'light' } } }),
  )
  await page.addInitScript(() => {
    localStorage.setItem('church-hub-theme', 'light')
    localStorage.setItem('church-hub-theme-preference', 'light')
  })
  await run(page)
  await context.close()
}
const slow = (ms: number, page: Page) => page.waitForTimeout(ms)

test('after-clip t317', async ({ browser }) => {
  test.setTimeout(120000)
  await record(browser, 't317', async (page) => {
    await page.goto('/songs?q=Cât de mare')
    await slow(1500, page)
    await page.getByTestId('song-card-open').first().click()
    await expect(page.getByTestId('song-slide-0')).toBeVisible()
    await slow(3000, page)
    await page.getByTestId('song-back').click()
    await slow(2000, page)
    await openBible(page)
    await slow(3000, page)
    await page.getByTestId('bible-back').click()
    await slow(2000, page)
  })
})

test('after-clip t318', async ({ browser, request }) => {
  test.setTimeout(120000)
  const room = await addRoom(request, `Tineret ${Date.now()}`)
  await record(browser, 't318', async (page) => {
    await page.goto(`/songs/${songId}`)
    await expect(page.getByTestId('song-phone-hide')).toBeVisible()
    await slow(2500, page)
    await page.getByTestId('song-phone-next').click()
    await slow(1500, page)
    await page.goto('/chat')
    await openRoom(page, room.name)
    await slow(1500, page)
    const box = page.getByTestId('chat-composer').getByRole('textbox')
    await box.click()
    await page.keyboard.type('Ne vedem la ora 10', { delay: 70 })
    await slow(1200, page)
    await box.blur()
    await slow(1500, page)
    await page.goto(`/songs/${songId}`)
    await expect(page.getByTestId('song-phone-hide')).toBeVisible()
    await slow(1000, page)
    await page.getByTestId('song-phone-hide').click()
    await slow(2000, page)
  })
  await deleteRooms(request, [room])
})

test('after-clip t319', async ({ browser }) => {
  test.setTimeout(120000)
  await record(browser, 't319', async (page) => {
    await page.goto('/songs?fromSong=true')
    await slow(2000, page)
    await page.getByTestId('mobile-tab-music').click()
    await slow(2500, page)
    await page.getByTestId('phone-menu-button').click()
    await slow(2500, page)
  })
})
