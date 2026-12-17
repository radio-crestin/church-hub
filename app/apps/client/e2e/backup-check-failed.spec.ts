import { expect, test } from '@playwright/test'

import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import ro from '../src/i18n/locales/ro/settings.json' with { type: 'json' }

/**
 * A backup copy that fails its check (the server's `backup_check_failed`:
 * see backup-while-writing.api.spec.ts for the server's side) is said so,
 * not passed off as a folder problem.
 */

const folder = makeTempDir('church-hub-e2e-check-failed-')

test.beforeAll(async ({ request }) => {
  const set = await request.put('/api/backup/config', {
    data: { localBackupPath: folder },
  })
  expect(set.ok()).toBe(true)
})

test.afterAll(async ({ request }) => {
  await request.put('/api/backup/config', { data: { localBackupPath: null } })
  removeTempDir(folder)
})

test('a local backup that fails its check says so', async ({ page }) => {
  await page.route('**/api/backup/local/now', (route) =>
    route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'backup_check_failed' }),
    }),
  )
  await page.goto('/settings/backup')
  await page.getByTestId('local-backup-now').click()
  // The test app speaks Romanian.
  await expect(
    page.getByText(ro.sections.backup.toast.checkFailed),
  ).toBeVisible()
})
