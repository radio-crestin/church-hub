import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { rememberAppSettings } from './helpers/keep-app-settings'

/**
 * A church that sets up live translation for the first time translates
 * Romanian into English only: one target, whichever way the install
 * started (the shipped settings, or none saved at all), in a voice the
 * default engine has.
 */

const KEY = 'live_translation_settings'

/** What a new install saves, from the shipped fixtures. */
const SHIPPED = (
  JSON.parse(
    readFileSync(
      new URL(
        '../../server/src/db/fixtures/default-settings.json',
        import.meta.url,
      ),
      'utf8',
    ),
  ) as { key: string; value: string }[]
).find((setting) => setting.key === KEY)?.value as string

let restore: () => Promise<void>

test.beforeEach(async ({ request }) => {
  restore = await rememberAppSettings(request, [KEY])
})

test.afterEach(async () => {
  await restore()
})

async function expectRomanianToEnglishOnly(page: Page) {
  const settings = await (
    await page.request.get('/api/live-translation/settings')
  ).json()
  expect(settings.sourceLanguage).toBe('ro')
  // One target, in a voice of the default engine (OpenAI), so it can start.
  expect(settings.engine).toBe('openai')
  expect(settings.targets).toEqual([
    expect.objectContaining({ targetLanguage: 'en', voiceName: 'alloy' }),
  ])

  await setAppLanguage(page, 'en')
  await page.goto('/live-translation/')
  await expect(page.getByTestId('live-translation-languages')).toHaveText(
    /^Romanian\s*→\s*English$/,
  )

  await page.goto('/dashboard')
  await expect(
    page.getByTestId('live-translation-card-languages').locator('span'),
  ).toHaveText(['English'])
}

test('a new install translates Romanian into English only', async ({
  page,
  request,
}) => {
  const saved = await request.post('/api/settings/app_settings', {
    data: { key: KEY, value: SHIPPED },
  })
  expect(saved.ok()).toBe(true)
  await expectRomanianToEnglishOnly(page)
})

test('with no settings saved, it translates Romanian into English only', async ({
  page,
  request,
}) => {
  const deleted = await request.delete(`/api/settings/app_settings/${KEY}`)
  expect(deleted.ok() || deleted.status() === 404).toBe(true)
  await expectRomanianToEnglishOnly(page)
})
