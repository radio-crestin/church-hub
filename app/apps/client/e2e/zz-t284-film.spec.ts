import { writeFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

import { fakeChurchHubCloud } from './helpers/fake-church-hub-cloud'

// Temporary: films T-284's onboarding for its video. Never committed.
const OUT = '/home/sf/projects/church-hub/.superfactory/worktrees/T-284/out'
const MODE = process.env.FILM_MODE ?? 'after'
const SIZE = { width: 1920, height: 1080 }
test.use({ viewport: SIZE, video: { mode: 'on', size: SIZE } })
test.setTimeout(120_000)

const NEXT = /^(Continue|Continuă)$/

for (const scheme of ['light', 'dark'] as const) {
  test(`film ${scheme}`, async ({ page, request }) => {
    const before: Record<string, string> = {}
    for (const key of ['theme', 'language']) {
      const res = await request.get(`/api/settings/app_settings/${key}`)
      before[key] = (await res.json()).data?.value ?? ''
    }
    await request.post('/api/settings/app_settings', {
      data: { key: 'onboarding_pending', value: 'true' },
    })
    const start = Date.now()
    const marks: Record<string, number> = {}
    const mark = (name: string) => {
      marks[name] = (Date.now() - start) / 1000
    }
    const shot = (name: string) =>
      page.screenshot({ path: `${OUT}/shots/${MODE}-${name}-${scheme}.png` })
    try {
      const cloud = await fakeChurchHubCloud(page)
      await page.route('**/api/sync/cloud/owner/providers', (route) =>
        route.fulfill({ json: { data: { providers: ['google', 'apple'] } } }),
      )
      await page.goto('/')
      const onboarding = page.getByTestId('onboarding')
      await onboarding
        .getByRole('button', { name: 'English', exact: true })
        .click()
      await onboarding

        .getByRole('button', {
          exact: true,
          name: scheme === 'light' ? 'Light' : 'Dark',
        })
        .click()
      await onboarding.getByRole('button', { name: NEXT }).click()
      await onboarding.getByRole('button', { name: NEXT }).click()
      const google = onboarding.getByTestId('onboarding-cloud-sign-in')
      await expect(google).toBeVisible()
      await page.waitForTimeout(600)
      mark('cloud')
      await shot('cloud')
      await page.waitForTimeout(2500)
      await google.hover()
      await page.waitForTimeout(1200)
      const popup = page.waitForEvent('popup')
      await google.click()
      await (await popup).close()
      await page.waitForTimeout(1800)
      await shot('waiting')
      cloud.sync = 'owned'
      cloud.backupOn = true
      const church = onboarding.getByTestId('onboarding-church')
      await expect(church).toBeVisible()
      mark('church')
      await page.waitForTimeout(1500)
      await shot('church')
      await church
        .getByTestId('church-profile-name')
        .pressSequentially('Biserica Emanuel', { delay: 60 })
      await church
        .getByTestId('church-profile-city')
        .pressSequentially('Arad', { delay: 60 })
      await page.waitForTimeout(600)
      mark('country')
      const country = church.getByTestId('church-profile-country')
      await country.click()
      await page.waitForTimeout(1500)
      await shot('country-open')
      await page
        .getByTestId('church-profile-country-search')
        .pressSequentially('rom', { delay: 200 })
      await page.waitForTimeout(1500)
      await shot('country-rom')
      await page.keyboard.press('Enter')
      await page.waitForTimeout(800)
      mark('keyboard')
      await country.focus()
      await page.keyboard.type('germ', { delay: 200 })
      await page.waitForTimeout(1200)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(800)
      await shot('church-filled')
      mark('save')
      await church.getByTestId('onboarding-church-save').click()
      await expect(
        onboarding.getByTestId('onboarding-church-page'),
      ).toBeVisible()
      await page.waitForTimeout(2500)
      await shot('done')
      mark('end')
    } finally {
      for (const [key, value] of Object.entries(before)) {
        if (value) {
          await request.post('/api/settings/app_settings', {
            data: { key, value },
          })
        }
      }
      await request.post('/api/settings/app_settings', {
        data: { key: 'onboarding_pending', value: 'false' },
      })
      await page.close()
      const video = page.video()
      if (video) await video.saveAs(`${OUT}/demo/rec/${MODE}-${scheme}.webm`)
      writeFileSync(
        `${OUT}/demo/rec/${MODE}-${scheme}.json`,
        JSON.stringify(marks),
      )
    }
  })
}
