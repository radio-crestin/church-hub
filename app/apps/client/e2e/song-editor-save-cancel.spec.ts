import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The song editor's bar: Anulează and Salvează, always both there. Salvează
 * stores the song and closes the editor, or with nothing changed just closes
 * it, as a confirmation. Anulează closes it without storing, asking first when
 * something was changed. No "Salvat" label sits in the bar.
 */

async function createSong(request: APIRequestContext) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Save cancel ${Date.now()}`,
      slides: [{ content: '<p>Prima strofă</p>', sortOrder: 0 }],
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data as { id: number; title: string }
}

async function storedTitle(request: APIRequestContext, songId: number) {
  const { data } = await (await request.get(`/api/songs/${songId}`)).json()
  return data.title as string
}

async function openEditor(page: Page, songId: number) {
  await page.goto(`/songs/${songId}?edit=slides`)
  await expect(page.getByTestId('song-editor-details')).toBeVisible({
    timeout: 15000,
  })
}

const titleInput = (page: Page) =>
  page.getByTestId('song-editor-details').locator('input').first()

test.describe('Song editor: Save and Cancel', () => {
  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'ro')
    await page.setViewportSize({ width: 1600, height: 900 })
  })

  test('Salvează with no changes only closes the editor', async ({
    page,
    request,
  }) => {
    const song = await createSong(request)
    try {
      await openEditor(page, song.id)
      const save = page.getByTestId('song-editor-save')
      await expect(save).toHaveText('Salvează')
      await expect(save).toBeEnabled()
      await expect(page.getByTestId('song-editor-cancel')).toHaveText(
        'Anulează',
      )
      await expect(
        page.getByTestId('song-editor-header').getByText('Salvat'),
      ).toHaveCount(0)

      await save.click()
      await expect(page).toHaveURL(new RegExp(`/songs/${song.id}$`))
      await expect(page.getByTestId('song-edit')).toBeVisible()
    } finally {
      await request.delete(`/api/songs/${song.id}`)
    }
  })

  test('Salvează with changes stores them and closes the editor', async ({
    page,
    request,
  }) => {
    const song = await createSong(request)
    try {
      await openEditor(page, song.id)
      await titleInput(page).fill(`${song.title} (nou)`)
      await page.getByTestId('song-editor-save').click()

      await expect(page).toHaveURL(new RegExp(`/songs/${song.id}$`))
      expect(await storedTitle(request, song.id)).toBe(`${song.title} (nou)`)
    } finally {
      await request.delete(`/api/songs/${song.id}`)
    }
  })

  test('Anulează discards the changes after asking', async ({
    page,
    request,
  }) => {
    const song = await createSong(request)
    try {
      await openEditor(page, song.id)
      await titleInput(page).fill(`${song.title} (renunț)`)
      await page.getByTestId('song-editor-cancel').click()

      // Something changed, so it asks before throwing it away.
      const dialog = page.getByRole('dialog')
      await expect(dialog).toBeVisible()
      await dialog.getByRole('button', { name: /renunță|discard/i }).click()

      await expect(page).toHaveURL(new RegExp(`/songs/${song.id}$`))
      expect(await storedTitle(request, song.id)).toBe(song.title)
    } finally {
      await request.delete(`/api/songs/${song.id}`)
    }
  })
})
