import { expect, test } from '@playwright/test'

import { fakeDesktopShell } from './helpers/fake-desktop-shell'
import { clearNotifications } from './helpers/song-folder-source'

/**
 * The Intel version of Church Hub on an Apple silicon Mac (CH-416): macOS 28
 * won't open it there, so the shell offers it the Apple silicon build of the
 * version it already runs (tauri/src/updater_plugin.rs). The app says that,
 * not "version X is available" about the version one has.
 */

const VERSION = '99.0.0'

// Its two updates would pop up over the next spec's page on a new screen.
test.afterAll(({ request }) => clearNotifications(request))

/** What the updater plugin answers when it found `version`. */
const updateFound = (version: string) => ({
  'plugin:app|version': VERSION,
  'plugin:updater|check': {
    rid: 1,
    currentVersion: VERSION,
    version,
    body: 'Notes',
    rawJson: {},
  },
})

test('an Intel version on an Apple silicon Mac says it must be replaced, and offers the right one', async ({
  page,
  request,
}) => {
  // The version one runs is often in the history already, as an update.
  await request.post('/api/notifications/app-update', {
    data: { version: VERSION },
  })
  await fakeDesktopShell(page, { answers: updateFound(VERSION) })

  await page.goto('/settings/updates')
  const panel = page.getByTestId('update-panel')
  await expect(panel).toContainText(
    /This copy is made for Intel Macs|Această copie este făcută pentru Mac-urile cu Intel/,
  )
  await expect(page.getByTestId('update-apple-silicon')).toContainText(
    /macOS 28 won’t open it on this Mac|macOS 28 nu o va mai deschide pe acest Mac/,
  )
  await expect(page.getByTestId('update-new-version')).toHaveCount(0)
  await expect(page.getByTestId('update-download')).toBeEnabled()

  await page.goto('/notifications')
  const cards = page.getByTestId('notification-app-update')
  const move = cards.filter({
    hasText:
      /Get Church Hub for Apple silicon|Instalează Church Hub pentru Apple silicon/,
  })
  await expect(move).toHaveCount(1)
  await expect(move.getByTestId('notification-download-update')).toBeVisible()
  // The older card about the same version doesn't start this download.
  const update = cards.filter({
    hasText: new RegExp(`(Update|Actualizarea) v${VERSION}`),
  })
  await expect(update).toHaveCount(1)
  await expect(update.getByTestId('notification-download-update')).toHaveCount(
    0,
  )
})

test('a newer version is still an ordinary update', async ({ page }) => {
  await fakeDesktopShell(page, { answers: updateFound('99.1.0') })
  await page.goto('/settings/updates')
  await expect(page.getByTestId('update-new-version')).toHaveText('v99.1.0')
  await expect(page.getByTestId('update-panel')).toContainText(
    /Version 99\.1\.0 is available|Versiunea 99\.1\.0 este disponibilă/,
  )
  await expect(page.getByTestId('update-apple-silicon')).toHaveCount(0)
})
