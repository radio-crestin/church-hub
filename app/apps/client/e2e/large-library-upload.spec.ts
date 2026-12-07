import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import {
  LARGE_LIBRARY_SONGS,
  residentMiB,
  seedLargeLibrary,
} from './helpers/large-library'
import {
  type RecordingProxy,
  startRecordingProxy,
} from './helpers/recording-proxy'
import { SyncService } from './helpers/sync-service'
import { checksTimingBudgets } from './helpers/timing-budgets'

/**
 * A large church (28,000 songs) uploads its whole library: the first cloud
 * sync (its changes in batches) and a share of every song (one manifest of
 * about 10 MB). Every body goes gzipped and streamed (chunked, never built
 * whole), and the server keeps answering while it uploads: /api/health
 * stays quick, so the app, its screens and phones never freeze.
 */

/** The slowest /api/health answer allowed while an upload runs. */
const HEALTH_BUDGET_MS = 500
/** A share's save or "Sync now" answers within this, whatever its size. */
const ANSWER_BUDGET_MS = 1_000
const SHARE_NAME = 'Toate cântările'

interface ShareState {
  id: number
  manifestUrl: string | null
  songCount: number
  lastError: string | null
  syncing: boolean
}

async function readShare(api: APIRequestContext): Promise<ShareState> {
  const { data } = await (await api.get('/api/song-sources/shares')).json()
  return data[0]
}

/** Waits for the share's background publish to end, and checks it worked. */
async function waitForPublished(api: APIRequestContext): Promise<ShareState> {
  await expect
    .poll(async () => (await readShare(api)).syncing, {
      timeout: 600_000,
      intervals: [500],
    })
    .toBe(false)
  const share = await readShare(api)
  expect(share.lastError).toBeNull()
  return share
}

interface Phase {
  name: string
  seconds: number
  healthMaxMs: number
  healthP95Ms: number
  peakMiB: number | null
}

/** Times /api/health and samples the server's memory until stopped. */
function startSampler(api: APIRequestContext, pid: number) {
  let running = true
  let health: number[] = []
  let peak: number | null = null
  let started = performance.now()
  const loop = (async () => {
    while (running) {
      const sent = performance.now()
      const answer = await api.get('/api/health')
      health.push(performance.now() - sent)
      expect(answer.ok()).toBe(true)
      const rss = residentMiB(pid)
      if (rss !== null) peak = Math.max(peak ?? 0, rss)
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  })()
  return {
    /** This phase's numbers; the next one starts now. */
    phase(name: string): Phase {
      const sorted = [...health].sort((a, b) => a - b)
      const result = {
        name,
        seconds: Math.round((performance.now() - started) / 100) / 10,
        healthMaxMs: Math.round(sorted.at(-1) ?? 0),
        healthP95Ms: Math.round(sorted[Math.floor(sorted.length * 0.95)] ?? 0),
        peakMiB: peak,
      }
      health = []
      peak = null
      started = performance.now()
      return result
    },
    stop: async () => {
      running = false
      await loop
    },
  }
}

test.describe
  .serial('Large library uploads', () => {
    test.setTimeout(900_000)

    const s3 = new FakeS3()
    const service = new SyncService()
    const server = new ExtraServer()
    let proxy: RecordingProxy
    let api: APIRequestContext

    test.beforeAll(async () => {
      test.setTimeout(900_000)
      await s3.start()
      await service.start(s3.endpoint)
      proxy = await startRecordingProxy(service.url)
      await server.start()
      await server.stop()
      seedLargeLibrary(server.databasePath)
      await server.start()
      api = await server.adminRequest()
    })

    test.afterAll(async () => {
      await api?.dispose()
      await server.dispose()
      await proxy?.stop()
      await service.dispose()
      await s3.stop()
    })

    test('the first sync and a whole-library share go gzipped and streamed, and the server stays responsive', async () => {
      const sampler = startSampler(api, server.pid as number)
      const phases: Phase[] = []
      try {
        const connected = await api.post('/api/sync/cloud', {
          data: { serviceUrl: proxy.url },
        })
        expect(connected.status()).toBe(200)
        await expect
          .poll(
            async () => {
              const { data } = await (await api.get('/api/sync/status')).json()
              expect(data.lastError ?? null).toBeNull()
              return data.lastSyncAt !== null
            },
            { timeout: 600_000, intervals: [1_000] },
          )
          .toBe(true)
        phases.push(sampler.phase('first sync'))

        // Saved at once; the library is published in the background.
        const sent = performance.now()
        const shared = await api.post('/api/song-sources/shares', {
          data: {
            name: SHARE_NAME,
            categoryIds: null,
            songIds: [],
            listed: false,
          },
        })
        expect(performance.now() - sent).toBeLessThan(ANSWER_BUDGET_MS)
        expect(shared.status(), await shared.text()).toBe(201)
        expect((await shared.json()).data.syncing).toBe(true)
        await waitForPublished(api)
        phases.push(sampler.phase('whole-library share'))
      } finally {
        await sampler.stop()
      }
      for (const phase of phases) {
        test.info().annotations.push({
          type: 'measured',
          description: JSON.stringify(phase),
        })
      }

      // Every JSON body went gzipped and chunked (no Content-Length: streamed).
      const commits = proxy.requests.filter(
        (r) => r.method === 'POST' && r.path.endsWith('/changes'),
      )
      const manifests = proxy.requests.filter(
        (r) => r.method === 'PUT' && r.path.endsWith('/manifest'),
      )
      const mib = (bytes: number) => (bytes / 1048576).toFixed(2)
      test.info().annotations.push({
        type: 'measured',
        description:
          `manifest sent as ${mib(manifests[0]?.bytes ?? 0)} MiB ` +
          `(${manifests[0]?.contentEncoding ?? 'plain'}); changes: ` +
          `${mib(commits.reduce((sum, r) => sum + r.bytes, 0))} MiB in ${commits.length} batches ` +
          `(${commits[0]?.contentEncoding ?? 'plain'})`,
      })

      expect(await readShare(api)).toMatchObject({
        songCount: LARGE_LIBRARY_SONGS,
      })
      expect(commits.length).toBeGreaterThanOrEqual(
        Math.ceil(LARGE_LIBRARY_SONGS / 500),
      )
      for (const sent of [...commits, ...manifests]) {
        expect(sent).toMatchObject({
          contentEncoding: 'gzip',
          transferEncoding: 'chunked',
          contentLength: null,
          status: 200,
        })
      }

      if (checksTimingBudgets) {
        for (const phase of phases) {
          expect(
            phase.healthMaxMs,
            `${phase.name}: slowest /api/health`,
          ).toBeLessThan(HEALTH_BUDGET_MS)
        }
      }
    })

    test('"Sync now" answers at once, shows the share syncing, and a second click starts no second publish', async ({
      browser,
    }) => {
      const manifestPuts = () =>
        proxy.requests.filter(
          (r) => r.method === 'PUT' && r.path.endsWith('/manifest'),
        ).length
      const before = manifestPuts()
      const { id } = await readShare(api)

      const sent = performance.now()
      const first = await api.post(`/api/song-sources/shares/${id}/sync`)
      expect(performance.now() - sent).toBeLessThan(ANSWER_BUDGET_MS)
      expect(first.status()).toBe(202)
      expect((await first.json()).data.syncing).toBe(true)
      // A second request while it runs joins it.
      const second = await api.post(`/api/song-sources/shares/${id}/sync`)
      expect(second.status()).toBe(202)
      expect((await second.json()).data.syncing).toBe(true)
      await waitForPublished(api)
      expect(manifestPuts() - before).toBe(1)

      // The page: "Sync now" reads "Syncing…" while it runs, then the share
      // shows its link and no error.
      const context = await browser.newContext({
        baseURL: server.baseURL,
        storageState: { cookies: [], origins: [] },
      })
      try {
        const users = (
          await (await context.request.get('/api/auth/local-users')).json()
        ).data as { id: number; isSuperAdmin: boolean }[]
        const admin = users.find((user) => user.isSuperAdmin)
        await context.request.post('/api/auth/login', {
          data: { userId: admin?.id },
        })
        const page = await context.newPage()
        await page.goto('/settings/songs/share-songs')
        const row = page.getByTestId('library-share')
        await row
          .getByRole('button', { name: /^(Sync now|Sincronizează acum)$/ })
          .click()
        const syncing = row.getByRole('button', {
          name: /^(Syncing…|Se sincronizează…)$/,
        })
        await expect(syncing).toBeVisible()
        await expect(syncing).toBeDisabled()
        await expect(
          row.getByRole('button', { name: /^(Sync now|Sincronizează acum)$/ }),
        ).toBeEnabled({ timeout: 600_000 })
        await expect(row.getByTestId('library-share-link')).toBeVisible()
        await expect(row).not.toContainText('Sync service')
        expect(manifestPuts() - before).toBe(2)
      } finally {
        await context.close()
      }
    })
  })
