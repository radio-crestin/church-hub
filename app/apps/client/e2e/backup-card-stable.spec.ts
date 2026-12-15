import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'

/**
 * T-165: while the backup status loaded, the local-backup card grew and its
 * "Remove" (Elimină) button slid into the place of "Choose folder", so a click
 * meant for one cleared the backup folder. The card now keeps its layout from
 * loading to loaded, and removing the folder asks first.
 */
test.describe('Local backup card', () => {
  let folder: string

  test.beforeEach(async ({ request }) => {
    folder = makeTempDir('ch-backup-stable-')
    await request.put('/api/backup/config', {
      data: { localBackupPath: folder },
    })
    for (let i = 0; i < 2; i++) {
      expect((await request.post('/api/backup/local/now')).ok()).toBeTruthy()
    }
  })

  test.afterEach(async ({ request }) => {
    await request.put('/api/backup/config', { data: { localBackupPath: null } })
    removeTempDir(folder)
  })

  test('nothing moves between loading and loaded, and Remove asks first', async ({
    page,
    request,
  }) => {
    // The desktop shell is what shows "Choose folder" and "Remove".
    await page.addInitScript(() => {
      ;(window as unknown as Record<string, unknown>).__TAURI__ = {}
    })
    // A slow status answer, so the loading layout stays up to be measured.
    let releaseStatus = () => {}
    const statusHeld = new Promise<void>((resolve) => {
      releaseStatus = resolve
    })
    await page.route('**/api/backup/status', async (route) => {
      await statusHeld
      await route.continue()
    })

    // The text above the buttons in one language, in its final font: on a
    // fresh server the page could switch language or font between the two
    // measurements, rewrapping that text, which says nothing about the card.
    await setAppLanguage(page, 'en')
    await page.goto('/settings/backup')
    await expect(page.getByTestId('backup-drive-loading')).toBeVisible()
    const panel = page.getByTestId('local-backup-panel')
    const choose = page.getByTestId('local-backup-choose')
    await expect(choose).toBeDisabled()
    await expect(
      panel.getByRole('heading', { name: 'Local backup' }),
    ).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    // The card sits below Church Hub Cloud and Google Drive, which load on
    // their own: what must not move is the card's size and its buttons.
    const layout = async () => {
      const card = await panel.boundingBox()
      const button = await choose.boundingBox()
      if (!card || !button) throw new Error('the local backup card is hidden')
      return {
        card: { width: card.width, height: card.height },
        choose: {
          x: button.x - card.x,
          y: button.y - card.y,
          width: button.width,
          height: button.height,
        },
      }
    }
    const before = await layout()

    releaseStatus()
    await expect(page.getByTestId('local-backup-row')).toHaveCount(2)
    await expect(page.getByTestId('local-backup-path')).toHaveText(folder)
    expect(await layout()).toEqual(before)

    // Remove opens a confirmation; cancelling keeps the folder.
    await page.getByTestId('local-backup-clear').click()
    const dialog = page.getByTestId('local-backup-clear-dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: /Cancel|Anulează/ }).click()
    await expect(dialog).toBeHidden()
    const kept = await (await request.get('/api/backup/status')).json()
    expect(kept.data.localBackupPath).toBe(folder)

    // Confirming it stops local backups.
    await page.getByTestId('local-backup-clear').click()
    await page.getByTestId('local-backup-clear-confirm').click()
    await expect(page.getByTestId('local-backup-path')).not.toHaveText(folder)
    const cleared = await (await request.get('/api/backup/status')).json()
    expect(cleared.data.localBackupPath).toBeNull()
  })

  test('a backup reads its date in the app language, and restoring it is the primary action', async ({
    page,
  }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/settings/backup')
    const row = page.getByTestId('local-backup-row').first()
    // "14.12.2026, 15:32:24", not "12/14/2026, 3:32:24 PM".
    await expect(row).toContainText(/\d{1,2}\.\d{1,2}\.\d{4}, \d{1,2}:\d{2}/)
    await expect(row).not.toContainText(/[AP]M/)

    // Restoring is the blue primary action, not an off-palette orange.
    await row.getByTestId('local-backup-restore').click()
    const confirm = page.getByTestId('local-backup-restore-confirm')
    await expect(confirm).toHaveCSS('background-color', 'rgb(0, 112, 221)')
    await page.getByRole('button', { name: /^(Cancel|Anulează)$/ }).click()
    await expect(confirm).toBeHidden()
  })
})
