import { writeFileSync } from 'node:fs'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { type BucketUse, bucketUse } from './helpers/bucket-use'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { joinedDevice, joinTarget } from './helpers/join-target'
import { mintDevice } from './helpers/mint-device'
import { CLOUD_BUDGETS, type CloudPhaseName } from './helpers/resource-budgets'
import {
  readSidecarProbe,
  SIDECAR_PROBE_PRELOAD,
  type SidecarProbeSample,
  sidecarProbeFile,
  sidecarUse,
} from './helpers/sidecar-probe'
import { SYNC_BUCKET, SyncService } from './helpers/sync-service'

/**
 * What the church PC on cloud sync costs the backend and its bucket (epic
 * CH-259, T-263): idle, with slides changing, with the same state sent
 * again and again, and with phones calling. Each phase's bucket operations
 * and bytes a minute, and the PC's requests to the backend, must stay
 * within CLOUD_BUDGETS (helpers/resource-budgets.ts): the backend writes
 * to its bucket only when something changed. E2E_CLOUD_PHASE_SECONDS sets
 * each phase's length (30 s).
 */

const PHASE_SECONDS = Number(process.env.E2E_CLOUD_PHASE_SECONDS ?? 30)
/** How often the slides phase moves the slide, and the re-send phase re-sends. */
const SLIDE_EVERY_MS = 2_000
const RESEND_EVERY_MS = 1_000
const PHONES = 3

const s3 = new FakeS3()
const service = new SyncService()
const pc = new ExtraServer()
const probeFile = () => sidecarProbeFile(pc.dataDir)
const serviceHost = () => new URL(service.url).host
const stateKey = (churchId: string) =>
  `/${SYNC_BUCKET}/sync-state/${churchId}.bin`

/** The request log's lines (`GET /live/churches/:churchId 200 3ms`) a minute, by route. */
function routesPerMin(log: string, seconds: number): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const [, route] of log.matchAll(
    /^((?:GET|PUT|POST|DELETE|HEAD) \S+) \d{3} /gm,
  )) {
    counts[route as string] = (counts[route as string] ?? 0) + 1
  }
  return Object.fromEntries(
    Object.entries(counts).map(([route, n]) => [
      route,
      Math.round((n / seconds) * 600) / 10,
    ]),
  )
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

interface CloudPhase {
  phase: CloudPhaseName
  bucket: BucketUse
  /** The PC's requests to the backend a minute (fetches, its streams). */
  pcToBackendPerMin: number
  pcToBackend: Record<string, number>
  /** The backend's requests a minute, by route (its request log). */
  backendRoutes: Record<string, number>
  /** The church's state object at the phase's end, in bytes. */
  stateBytes: number
}

test.describe
  .serial('The backend and its bucket with the church PC on cloud sync', () => {
    test.setTimeout(600_000)

    let api: APIRequestContext
    let churchId = ''
    let songId = 0
    const phones: string[] = []
    const results: CloudPhase[] = []

    /** Runs `act` for the phase, measuring the bucket and the PC meanwhile. */
    const measure = async (
      phase: CloudPhaseName,
      act: (until: number) => Promise<unknown> = (until) =>
        sleep(until - Date.now()),
    ) => {
      const from = Date.now()
      const logFrom = service.log.length
      const before = readSidecarProbe(probeFile()) as SidecarProbeSample
      await act(from + PHASE_SECONDS * 1000)
      await sleep(Math.max(0, from + PHASE_SECONDS * 1000 - Date.now()))
      const to = Date.now()
      const after = readSidecarProbe(probeFile()) as SidecarProbeSample
      const pc = sidecarUse(before, after)
      const pcToBackend = Object.fromEntries(
        Object.entries(pc.outboundByKey).filter(([key]) =>
          key.includes(serviceHost()),
        ),
      )
      const result: CloudPhase = {
        phase,
        bucket: bucketUse(s3.ops, from, to),
        pcToBackendPerMin: Object.values(pcToBackend).reduce(
          (a, b) => a + b,
          0,
        ),
        pcToBackend,
        backendRoutes: routesPerMin(
          service.log.slice(logFrom),
          (to - from) / 1000,
        ),
        stateBytes: s3.objects.get(stateKey(churchId))?.length ?? 0,
      }
      process.stdout.write(`[cloud-bucket] ${JSON.stringify(result)}\n`)
      results.push(result)
      return result
    }

    const expectWithin = (result: CloudPhase) => {
      const budget = CLOUD_BUDGETS[result.phase]
      expect
        .soft(result.bucket.writesPerMin, `${result.phase}: bucket writes/min`)
        .toBeLessThanOrEqual(budget.bucketWritesPerMin)
      expect
        .soft(result.bucket.writtenKbPerMin, `${result.phase}: KB written/min`)
        .toBeLessThanOrEqual(budget.bucketWrittenKbPerMin)
      expect
        .soft(result.bucket.opsPerMin, `${result.phase}: bucket ops/min`)
        .toBeLessThanOrEqual(budget.bucketOpsPerMin)
      expect
        .soft(result.pcToBackendPerMin, `${result.phase}: PC requests/min`)
        .toBeLessThanOrEqual(budget.pcToBackendPerMin)
    }

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await service.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
      await pc.start(
        {
          CHURCH_HUB_SYNC_URL: service.url,
          CHURCH_HUB_BACKEND_URL: service.url,
          CHURCH_HUB_SIGNALING_URL: service.url,
          SIDECAR_PROBE_FILE: probeFile(),
          // The song sources' check writes the library: not what is measured.
          CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
        },
        { preload: SIDECAR_PROBE_PRELOAD },
      )
      api = await pc.adminRequest()
    })

    test.afterAll(async () => {
      test.setTimeout(120_000)
      if (process.env.E2E_CLOUD_LOGS) {
        writeFileSync(`${process.env.E2E_CLOUD_LOGS}/pc.log`, pc.log)
        writeFileSync(`${process.env.E2E_CLOUD_LOGS}/backend.log`, service.log)
      }
      try {
        await api?.dispose()
        await pc.dispose()
      } finally {
        await service.dispose()
        await s3.stop()
      }
      process.stdout.write(`[cloud-bucket] all ${JSON.stringify(results)}\n`)
    })

    test('the PC joins the cloud, mints phones and holds the live state', async () => {
      expect(
        (
          await api.post('/api/sync/cloud', {
            data: { serviceUrl: service.url },
          })
        ).status(),
      ).toBe(200)
      expect(
        (await api.put('/api/remote-access', { data: { enabled: true } })).ok(),
      ).toBe(true)
      const users = (await (await api.get('/api/auth/local-users')).json())
        .data as {
        id: number
        isSuperAdmin: boolean
      }[]
      const admin = users.find((user) => user.isSuperAdmin)?.id as number
      for (let n = 1; n <= PHONES; n++) {
        phones.push(await mintDevice(api, admin, `E2E bucket phone ${n}`))
      }
      const target = await joinTarget(service.url, phones[0] as string)
      churchId = target.churchId
      // The song the slides phase presents, synced before anything is measured.
      const song = await api.post('/api/songs', {
        data: {
          title: `E2E Bucket Song ${Date.now()}`,
          slides: [0, 1, 2, 3].map((sortOrder) => ({
            content: `<p>Strofa ${sortOrder}</p><p>Mărire Ție, Doamne</p>`,
            sortOrder,
          })),
        },
      })
      expect(song.ok()).toBe(true)
      songId = (await song.json()).data.id
      await expect
        .poll(
          async () => {
            await api.post('/api/sync/now')
            return (await (await api.get('/api/sync/status')).json()).data
              .pendingCount
          },
          { timeout: 120_000, intervals: [500, 1000, 2000] },
        )
        .toBe(0)
      // The PC follows the live state and holds its lease.
      await expect
        .poll(
          async () => {
            const response = await fetch(
              `${service.url}/live/churches/${churchId}`,
              {
                headers: { Authorization: `Bearer ${target.token}` },
              },
            )
            return (await response.json()).lease?.deviceId ?? null
          },
          { timeout: 60_000 },
        )
        .toBeTruthy()
      // What joining and the first sync wrote is behind us.
      await sleep(10_000)
    })

    test('idle, the backend writes nothing and the PC asks little', async () => {
      expectWithin(await measure('cloud idle'))
    })

    test('slides changing: the live state is saved merged, the church’s state never', async () => {
      expect(
        (
          await api.post('/api/presentation/temporary-song', {
            data: { songId, slideIndex: 0 },
          })
        ).ok(),
      ).toBe(true)
      // Going live writes once: that is before the measure.
      await sleep(2_000)
      let forward = true
      const result = await measure('slides changing', async (until) => {
        while (Date.now() + SLIDE_EVERY_MS < until) {
          await api.post('/api/presentation/navigate-temporary', {
            data: {
              direction: forward ? 'next' : 'prev',
              requestTimestamp: Date.now(),
            },
          })
          forward = !forward
          await sleep(SLIDE_EVERY_MS)
        }
      })
      expectWithin(result)
      expect(result.bucket.writesByPrefix['sync-state'] ?? 0).toBe(0)
    })

    test('the same state sent again writes nothing', async () => {
      const result = await measure('same state re-sent', async (until) => {
        while (Date.now() + RESEND_EVERY_MS < until) {
          expect(
            (await api.put('/api/presentation/state', { data: {} })).ok(),
          ).toBe(true)
          await sleep(RESEND_EVERY_MS)
        }
      })
      expectWithin(result)
    })

    test('phones calling don’t rewrite the church’s state', async () => {
      const result = await measure('phones calling', async () => {
        for (const link of phones) {
          await joinedDevice(service.url, link)
          await joinedDevice(service.url, link)
        }
      })
      expectWithin(result)
      expect(result.bucket.writesByPrefix['sync-state'] ?? 0).toBe(0)
    })

    test('the church’s state doesn’t grow while nothing changes in it', () => {
      const sizes = results.map((result) => result.stateBytes)
      expect(Math.max(...sizes)).toBe(Math.min(...sizes))
    })
  })
