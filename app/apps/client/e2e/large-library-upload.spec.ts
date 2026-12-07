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

        const shared = await api.post('/api/song-sources/shares', {
          data: {
            name: 'Toate cântările',
            categoryIds: null,
            songIds: [],
            listed: false,
          },
          timeout: 600_000,
        })
        expect(shared.status(), await shared.text()).toBe(201)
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

      const { data: shares } = await (
        await api.get('/api/song-sources/shares')
      ).json()
      expect(shares[0]).toMatchObject({ songCount: LARGE_LIBRARY_SONGS })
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
  })
