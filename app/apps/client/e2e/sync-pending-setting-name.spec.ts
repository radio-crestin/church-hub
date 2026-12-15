import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import roSettings from '../src/i18n/locales/ro/settings.json' with {
  type: 'json',
}

/**
 * A synced setting waits in Settings › Backup's "To send" list by its name
 * ("Paginile din bara laterală"), never by its key (`sidebar_configuration`).
 */
const KEY = 'sidebar_configuration'

test('a queued setting is listed by its name, not its key', async ({
  page,
  request,
}) => {
  const saved = await request.get(`/api/settings/app_settings/${KEY}`)
  const value = (await saved.json()).data.value as string
  // Saved again as it is: it queues for the church without changing anything.
  const resave = await request.post('/api/settings/app_settings', {
    data: { key: KEY, value },
  })
  expect(resave.ok()).toBe(true)

  await setAppLanguage(page, 'ro')
  await page.goto('/settings/backup')
  const toSend = page.getByTestId('sync-pending-list')
  await expect(toSend).toContainText(
    roSettings.sections.sync.changes.settingName[KEY],
  )
  await expect(toSend).not.toContainText(KEY)
})
