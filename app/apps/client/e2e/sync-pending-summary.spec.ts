import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import roSettings from '../src/i18n/locales/ro/settings.json' with {
  type: 'json',
}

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

const RO_CHANGES = roSettings.sections.sync.changes
const roNumber = (n: number) => new Intl.NumberFormat('ro').format(n)

/**
 * The song count as the app writes it in Romanian: i18next picks the plural
 * form Intl gives the number ("2.004 cântări", but "2.000 de cântări").
 */
function roSongCount(count: number): string {
  const form = new Intl.PluralRules('ro').select(count) as
    | 'one'
    | 'few'
    | 'other'
  return RO_CHANGES.pendingKind[`song_${form}`].replace(
    '{{count, number}}',
    roNumber(count),
  )
}

/** "Ultimele 20 din 2.004". */
function roListed(listed: number, total: number): string {
  return RO_CHANGES.pendingListed
    .replace('{{listed, number}}', roNumber(listed))
    .replace('{{total, number}}', roNumber(total))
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
    request,
  }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/settings/backup')

    // Other specs on this worker may queue songs too, so the counts are read
    // from the server rather than assumed.
    const toSend = page.getByTestId('sync-pending-list')
    await expect(async () => {
      const { summary } = await pendingSummary(request)
      expect(summary.counts.song).toBeGreaterThanOrEqual(SEEDED_SONGS)
      await expect(toSend).toContainText(roSongCount(summary.counts.song), {
        timeout: 2_000,
      })
      await expect(toSend).toContainText(
        roListed(PREVIEW_ROWS, summary.total),
        { timeout: 2_000 },
      )
    }).toPass()

    const rows = toSend.getByRole('listitem')
    await expect(rows).toHaveCount(PREVIEW_ROWS)
    await expect(rows.first()).toContainText(newestTitle(prefix))

    await toSend.getByRole('button', { name: 'Arată mai multe' }).click()
    await expect(rows).toHaveCount(PREVIEW_ROWS * 2)
  })
})
