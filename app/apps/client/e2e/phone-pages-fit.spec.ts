import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { expectFitsThePhone, PHONES } from './helpers/phone-fit'

/**
 * The pages a phone connected to the church computer opens besides Songs
 * and Bible: Programs, a program, Gallery, Chat, Screens and the Settings
 * pages. Each fits the phone's width, with every control a finger's 44px.
 */

const PAGES = [
  '/schedules',
  '/gallery',
  '/chat',
  '/settings',
  '/settings/screens',
  '/settings/appearance',
  '/settings/phones',
  '/settings/users',
  '/settings/livestream/obs',
  '/settings/livestream/youtube',
  '/settings/songs/your-songs',
  '/settings/bible/translations',
  '/settings/sidebar',
  '/settings/backup',
]

test.use({ hasTouch: true, isMobile: true })

let programPath = ''
test.beforeAll(async ({ request }) => {
  const program = await request.post('/api/schedules', {
    data: {
      title: `Duminică dimineața, la telefon ${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
    },
  })
  programPath = `/schedules/${(await program.json()).data.id}`
})

test.afterAll(async ({ request }) => {
  await request.delete(`/api${programPath}`)
})

for (const phone of PHONES) {
  test(`the church computer's pages fit a ${phone.width}px phone`, async ({
    page,
  }) => {
    test.setTimeout(PAGES.length * 15_000)
    await page.setViewportSize(phone)
    await setAppLanguage(page, 'ro')
    for (const path of [...PAGES, programPath]) {
      await page.goto(path)
      await expect(page.locator('main')).toBeVisible({ timeout: 20_000 })
      await expect
        .soft(async () => expectFitsThePhone(page, path))
        .toPass({
          timeout: 5_000,
        })
    }
  })
}
