import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import {
  readCuratedLibrary,
  readPendingSubmissions,
} from './helpers/curated-library'
import { FakeS3 } from './helpers/fake-s3'
import { SyncService } from './helpers/sync-service'

/**
 * The curated Church Hub Library (T-177): a church submits songs, from a
 * song's action menu or a whole category, and they wait for a curator in
 * the service's private queue. Curators review them in the backend's
 * admin panel (churchhub-backend/test/admin-library.test.ts).
 */

const s3 = new FakeS3()
const service = new SyncService()

async function createSong(
  request: APIRequestContext,
  title: string,
  lyrics: string,
  categoryId?: number,
) {
  const response = await request.post('/api/songs', {
    data: { title, categoryId, slides: [{ content: lyrics, sortOrder: 0 }] },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data as { id: number; title: string }
}

/** Submits the song from its page's action menu, with a note. */
async function submitFromSongPage(page: Page, songId: number, note: string) {
  await page.goto(`/songs/${songId}`)
  await selectAction(page, 'song-actions-menu', 'song-submit-to-library')
  const dialog = page.getByTestId('submit-to-library-dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByTestId('submit-to-library-note').fill(note)
  await dialog.getByRole('button', { name: 'Send 1 song', exact: true }).click()
  await expect(page.getByText('1 song sent', { exact: true })).toBeVisible()
}

test.describe
  .serial('Church Hub Library', () => {
    test.setTimeout(120_000)

    test.beforeAll(async () => {
      await s3.start()
      await service.start(s3.endpoint, {
        LIBRARY_RATE_LIMIT_PER_MINUTE: '1000',
      })
    })

    // The texts the spec looks for are the English ones.
    test.beforeEach(({ page }) => setAppLanguage(page, 'en'))

    test.afterAll(async () => {
      await service.dispose()
      await s3.stop()
    })

    test('a church submits a song from its menu, and a category with a picked song', async ({
      page,
      request,
    }) => {
      await test.step('a church submits a song from its action menu', async () => {
        const song = await createSong(
          request,
          'Library Hymn',
          'Holy holy holy<br>Lord God almighty',
        )
        await submitFromSongPage(page, song.id, 'Words by a church member')
        const [sent] = readPendingSubmissions(s3).filter(
          (submission) => submission.title === 'Library Hymn',
        )
        expect(sent?.note).toBe('Words by a church member')
        expect(sent?.xml).toContain('Lord God almighty')
        // Nothing is published before a curator decides.
        expect((await readCuratedLibrary(s3)).manifest).toBeNull()
      })

      await test.step('a whole category and a picked song are sent at once', async () => {
        const uniq = Date.now()
        const category = (
          await (
            await request.post('/api/categories', {
              data: { name: `Library Batch ${uniq}` },
            })
          ).json()
        ).data as { id: number }
        await createSong(
          request,
          `Batch One ${uniq}`,
          'First batch song',
          category.id,
        )
        await createSong(
          request,
          `Batch Two ${uniq}`,
          'Second batch song',
          category.id,
        )
        await createSong(
          request,
          `Picked Alone ${uniq}`,
          'A song picked by hand',
        )

        await page.goto('/settings/songs/your-songs')
        await page
          .getByTestId(`category-submit-to-library-${category.id}`)
          .click()
        const dialog = page.getByTestId('submit-to-library-dialog')
        await expect(dialog).toBeVisible()
        await dialog
          .getByTestId('submit-to-library-search')
          .fill(`Picked Alone ${uniq}`)
        await dialog
          .getByTestId('submit-to-library-results')
          .getByRole('checkbox')
          .first()
          .check()
        await dialog
          .getByTestId('submit-to-library-note')
          .fill('Our youth songs')
        await dialog
          .getByRole('button', { name: 'Send 3 songs', exact: true })
          .click()
        await expect(
          page.getByText('3 songs sent', { exact: true }),
        ).toBeVisible()

        const sent = readPendingSubmissions(s3).filter((submission) =>
          submission.title.endsWith(` ${uniq}`),
        )
        expect(sent.map((submission) => submission.title).sort()).toEqual([
          `Batch One ${uniq}`,
          `Batch Two ${uniq}`,
          `Picked Alone ${uniq}`,
        ])
        // Sent together: one batch, with the note.
        expect(new Set(sent.map((submission) => submission.batchId)).size).toBe(
          1,
        )
        expect(sent[0]?.note).toBe('Our youth songs')
      })
    })
  })
