import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * A church's first upload queues its whole library (thousands of songs).
 * Settings › Backup must show how many changes wait, per kind, and only a
 * short preview of them: the endpoint answers with counts and a small page,
 * never the whole queue.
 */
const SEEDED_SONGS = 2000
const PREVIEW_ROWS = 20

interface PendingSummary {
  total: number
  counts: Record<string, number>
  pending: { entityType: string; title: string }[]
}

async function seedSongs(request: APIRequestContext, prefix: string) {
  const songs = Array.from({ length: SEEDED_SONGS }, (_, i) => ({
    title: `${prefix} ${String(i).padStart(4, '0')}`,
    slides: [{ content: `verse ${i}`, type: 'verse', sortOrder: 0 }],
  }))
  const res = await request.post('/api/songs/batch', { data: { songs } })
  expect(res.status()).toBe(201)
  return (await res.json()).data.songIds as number[]
}

async function pendingSummary(request: APIRequestContext, query = '') {
  const res = await request.get(`/api/sync/pending${query}`)
  expect(res.status()).toBe(200)
  const body = await res.text()
  return {
    bytes: body.length,
    summary: JSON.parse(body).data as PendingSummary,
  }
}

const newestTitle = (prefix: string) =>
  `${prefix} ${String(SEEDED_SONGS - 1).padStart(4, '0')}`

test.describe('Sync pending summary', () => {
  let songIds: number[] = []
  const prefix = `E2E Pending Queue ${Date.now()}`

  test.beforeAll(async ({ request }) => {
    test.setTimeout(120_000)
    songIds = await seedSongs(request, prefix)
  })

  test.afterAll(async ({ request }) => {
    await request.delete('/api/songs/bulk', { data: { ids: songIds } })
  })

  test('the endpoint returns the counts and a short page, never the whole queue', async ({
    request,
  }) => {
    const { bytes, summary } = await pendingSummary(request)

    expect(summary.total).toBeGreaterThanOrEqual(SEEDED_SONGS)
    expect(summary.counts.song).toBeGreaterThanOrEqual(SEEDED_SONGS)
    expect(summary.pending).toHaveLength(PREVIEW_ROWS)
    expect(summary.pending[0].title).toBe(newestTitle(prefix))
    // The whole queue of 2000 songs was ~290 KB; a 20-row page is ~3 KB.
    expect(bytes).toBeLessThan(10_000)

    const larger = await pendingSummary(request, '?limit=40')
    expect(larger.summary.pending).toHaveLength(40)

    const capped = await pendingSummary(request, '?limit=100000')
    expect(capped.summary.pending).toHaveLength(100)
  })

  test('settings shows the count per kind and only the preview rows', async ({
    page,
  }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/settings/backup')

    const toSend = page.getByTestId('sync-pending-list')
    await expect(toSend).toContainText(/2\.\d{3} de cântări/)
    await expect(toSend).toContainText(/Ultimele 20 din 2\.\d{3}/)

    const rows = toSend.getByRole('listitem')
    await expect(rows).toHaveCount(PREVIEW_ROWS)
    await expect(rows.first()).toContainText(newestTitle(prefix))

    await toSend.getByRole('button', { name: 'Arată mai multe' }).click()
    await expect(rows).toHaveCount(PREVIEW_ROWS * 2)
  })
})
