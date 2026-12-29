import type { Page } from '@playwright/test'

import { answerInLink } from './in-link'

/**
 * Shows the app in `lang` whatever the test database's saved language: the
 * saved preference wins over localStorage, so it is answered here.
 */
export async function setAppLanguage(page: Page, lang: 'en' | 'ro') {
  const path = '/api/settings/app_settings/language'
  const json = { data: { key: 'language', value: lang } }
  await page.route(`**${path}`, (route) => route.fulfill({ json }))
  await answerInLink(page, path, json)
}
