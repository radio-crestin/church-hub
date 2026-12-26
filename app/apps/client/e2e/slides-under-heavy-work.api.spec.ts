import { statSync } from 'node:fs'
import { availableParallelism, getPriority, loadavg } from 'node:os'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { answerOf } from './helpers/heavy-work/answer-of'
import {
  breakJob,
  runningJobs,
  timesStopped,
} from './helpers/heavy-work/break-job'
import { bibleJobs } from './helpers/heavy-work/cases/bible-jobs'
import { libraryJobs } from './helpers/heavy-work/cases/library-jobs'
import { mediaJobs } from './helpers/heavy-work/cases/media-jobs'
import { songJobs } from './helpers/heavy-work/cases/song-jobs'
import {
  inventedSongs,
  inventedTitle,
} from './helpers/heavy-work/invented-songs'
import { readRow } from './helpers/heavy-work/read-row'
import { startOperator } from './helpers/heavy-work/start-operator'
import type { HeavyJobCase, OperatorReport } from './helpers/heavy-work/types'
import { SyncService } from './helpers/sync-service'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import {
  checksTimingBudgets,
  MAX_LOAD_PER_CORE,
} from './helpers/timing-budgets'

/**
 * No feature slows the others down (docs/heavy-work.md): someone changes the
 * slides four times a second, searches songs and saves settings, while every
 * heavy job of the app runs at once, then while each is killed half way. The
 * slides answer at once, each job ends its work by itself, and nothing is
 * missing or there twice.
 */

test.describe.configure({ mode: 'serial', timeout: 600_000 })

/** On a machine with cores to spare, the slowest slide of all. */
const SLIDE_BUDGET_MS = 100
/** On any machine: a job on the server's own thread took seconds. */
const SLIDE_LIMIT_MS = 1500
const LIBRARY_SONGS = 1000

const server = new ExtraServer()
const s3 = new FakeS3()
const cloud = new SyncService()
const folder = makeTempDir('church-hub-heavy-work-')
const env = () => ({
  CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
  CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
  // No song source but the test's own.
  CHURCH_HUB_SONG_SOURCES_RELEASE_URL: `${s3.endpoint}/song-sources`,
})
let api: APIRequestContext
let shownSong = 0
let jobs: HeavyJobCase[] = []

const nameOf = ({ job }: HeavyJobCase) => job ?? 'gallery'

test.beforeAll(async () => {
  await s3.start()
  await cloud.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
  await server.start(env())
  api = await server.adminRequest()
  const { id: libraryId } = await answerOf<{ id: number }>(
    await api.post('/api/categories', { data: { name: 'Library' } }),
  )
  for (let from = 0; from < LIBRARY_SONGS; from += 500) {
    await answerOf(
      await api.post('/api/songs/batch', {
        data: {
          songs: inventedSongs('Library', 500, from),
          categoryId: libraryId,
        },
        timeout: 120_000,
      }),
    )
  }
  shownSong = readRow<{ id: number }>(
    server.databasePath,
    'SELECT id FROM songs WHERE title = ?',
    inventedTitle('Library', 0),
  ).id
  await answerOf(
    await api.put('/api/backup/config', { data: { localBackupPath: folder } }),
  )
  await answerOf(
    await api.post('/api/sync/cloud', {
      data: { serviceUrl: cloud.url },
      timeout: 300_000,
    }),
  )
  const church = {
    server,
    api,
    s3,
    folder,
    libraryId,
    librarySongs: LIBRARY_SONGS,
  }
  jobs = [
    ...songJobs(church),
    ...bibleJobs(church),
    ...mediaJobs(church),
    ...libraryJobs(church),
  ]
})

test.afterAll(async () => {
  await api?.dispose()
  await server.dispose()
  await cloud.dispose()
  await s3.stop()
  removeTempDir(folder)
})

const worst = (times: number[]) => Math.max(0, ...times)
const middle = (times: number[]) =>
  [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? 0

/** Every slide came, the right one; answers how one was late, or null. */
function lateSlide(what: string, report: OperatorReport): string | null {
  const { slides, reads, saves, failed, held } = report
  const answered = slides.map(({ answeredMs }) => answeredMs)
  const shown = slides.map(({ shownMs }) => shownMs)
  const load = (loadavg()[0] ?? 0) / availableParallelism()
  const measured = `${what}: ${slides.length} slides, answered in ${middle(answered)} ms (at worst ${worst(answered)}), on the projector in ${middle(shown)} (${worst(shown)}); a search ${middle(reads)} (${worst(reads)}), a save ${middle(saves)} (${worst(saves)}); load per core ${load.toFixed(2)}`
  test.info().annotations.push({ type: 'slides', description: measured })
  const lines = [measured, ...held].join('\n')
  // biome-ignore lint/suspicious/noConsole: the measured times, in the run's log
  console.log(lines)

  expect(failed, what).toEqual([])
  expect(Math.min(...shown), 'a slide the projector never heard of').not.toBe(
    -1,
  )
  const budget =
    checksTimingBudgets && load <= MAX_LOAD_PER_CORE
      ? SLIDE_BUDGET_MS
      : SLIDE_LIMIT_MS
  return worst([...answered, ...shown]) < budget ? null : lines
}

/**
 * No slide is late while `measure` does its work, given a name for its round.
 * When one is, the work is done once more: a job that holds the slides holds
 * them each time, a machine that was out of cores or memory doesn't.
 */
async function expectSlidesFirst(
  what: string,
  measure: (round: string) => Promise<OperatorReport>,
): Promise<void> {
  const late = lateSlide(what, await measure(what))
  if (!late) return
  const again = `Again ${what}`
  expect(lateSlide(again, await measure(again)), late).toBeNull()
}

test('slides come first while every heavy job runs at once', async () => {
  await expectSlidesFirst('Every heavy job at once', runEveryJob)
})

/** How far a process gives way to others: more, further than this test and its server. */
function priorityOf(pid: number): number {
  try {
    return getPriority(pid)
  } catch {
    // It ended meanwhile.
    return Number.POSITIVE_INFINITY
  }
}

async function runEveryJob(round: string): Promise<OperatorReport> {
  for (const job of jobs) await job.prepare?.(`${round} ${nameOf(job)}`)

  const operator = await startOperator(server, api, shownSong)
  const seen = new Set<string>()
  const givesWay = new Map<number, Promise<void>>()
  let running = true
  const watch = (async () => {
    while (running) {
      for (const { job, pid } of await runningJobs(api)) {
        seen.add(job)
        if (!pid || givesWay.has(pid)) continue
        // Asked again: in its first instant it is still like any program.
        givesWay.set(
          pid,
          expect
            .poll(() => priorityOf(pid), {
              message: `${job} gives way to the server on a busy computer`,
            })
            .toBeGreaterThan(getPriority()),
        )
      }
      // Asked without a pause, it would be the heaviest work of a small computer.
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
  })()
  const ends = await Promise.allSettled(
    jobs.map((job) => job.run(`${round} ${nameOf(job)}`)),
  )
  running = false
  await watch
  const report = await operator.stop()

  expect(
    ends.flatMap((end, i) =>
      end.status === 'rejected' ? [`${nameOf(jobs[i]!)}: ${end.reason}`] : [],
    ),
  ).toEqual([])
  expect(givesWay.size).toBeGreaterThan(0)
  await Promise.all(givesWay.values())
  for (const job of jobs) {
    if (job.job)
      expect([...seen], 'ran in a process of its own').toContain(job.job)
    await job.check(`${round} ${nameOf(job)}`)
  }
  return report
}

test('each heavy job killed half way ends its work, and nothing else hears of it', async () => {
  for (const job of jobs) {
    const { job: name, prepare, run, isHalfway, check } = job
    if (!name) continue
    await test.step(name, () =>
      expectSlidesFirst(`${name} killed once`, async (round) => {
        await prepare?.(round)
        const stopped = timesStopped(server, name)
        const operator = await startOperator(server, api, shownSong)
        await Promise.all([
          run(round),
          breakJob(api, name, {
            isHalfway: isHalfway && (() => isHalfway(round)),
          }),
        ])
        const report = await operator.stop()
        expect(timesStopped(server, name), 'it was stopped once').toBe(
          stopped + 1,
        )
        await check(round)
        return report
      }),
    )
  }
})

test('the library replaced by a file, killed while it writes, is whole', async () => {
  const count = () =>
    readRow<Record<string, number>>(
      server.databasePath,
      `SELECT (SELECT count(*) FROM songs) AS songs,
              (SELECT count(*) FROM song_slides) AS slides,
              (SELECT count(*) FROM bible_verses) AS verses,
              (SELECT count(*) FROM song_slides
                WHERE song_id NOT IN (SELECT id FROM songs)) AS lost`,
    )
  const before = count()
  expect(before.lost).toBe(0)
  const file = join(folder, 'library.db')
  await answerOf(
    await api.post('/api/database/export', {
      data: { destinationPath: file },
      timeout: 300_000,
    }),
  )
  await expectSlidesFirst('database-import killed once', async () => {
    const stopped = timesStopped(server, 'database-import')
    const operator = await startOperator(server, api, shownSong)
    const startedAt = Date.now()
    const isWriting = () => {
      const journal = statSync(`${server.databasePath}-wal`)
      return journal.mtimeMs > startedAt && journal.size > 8 * 1024 * 1024
    }
    await Promise.all([
      (async () => {
        const { success } = await answerOf<{ success: boolean }>(
          await api.post('/api/database/import', {
            data: {
              sourcePath: file,
              options: { songs: true, bible: true, schedules: true },
            },
            timeout: 300_000,
          }),
        )
        expect(success).toBe(true)
      })(),
      breakJob(api, 'database-import', { isHalfway: isWriting }),
    ])
    const report = await operator.stop()

    expect(timesStopped(server, 'database-import')).toBe(stopped + 1)
    expect(count()).toEqual(before)
    expect(readRow(server.databasePath, 'PRAGMA integrity_check')).toEqual({
      integrity_check: 'ok',
    })
    return report
  })
})

test('a job that hangs is started again; one that keeps failing says so, alone, until it is tried again', async () => {
  await server.stop()
  await server.start({ ...env(), CHURCH_HUB_HEAVY_JOB_QUIET_MS: '5000' })
  const songsImport = jobs.find(({ job }) => job === 'songs-import')!
  const { prepare, run, check, isHalfway } = songsImport
  let failed = ''

  await test.step('hung half way, it is stopped and goes on', async () => {
    // A paused process is the closest to a hung one, and Windows has none.
    if (process.platform === 'win32') return
    await expectSlidesFirst('songs-import hung', async (round) => {
      await prepare?.(round)
      const stopped = timesStopped(server, 'songs-import')
      const operator = await startOperator(server, api, shownSong)
      await Promise.all([
        run(round),
        breakJob(api, 'songs-import', {
          signal: 'SIGSTOP',
          isHalfway: () => isHalfway!(round),
        }),
      ])
      const report = await operator.stop()
      expect(timesStopped(server, 'songs-import')).toBe(stopped + 1)
      await check(round)
      return report
    })
  })

  await test.step('killed three times, only its own answer is an error', async () => {
    // Searches, saves and slides go on: none of them fails.
    await expectSlidesFirst('songs-import killed 3 times', async (round) => {
      await prepare?.(round)
      const operator = await startOperator(server, api, shownSong)
      const [answer] = await Promise.all([
        api.post('/api/songs/batch', {
          data: { songs: inventedSongs(round, 500) },
          timeout: 300_000,
        }),
        (async () => {
          for (const attempt of [1, 2, 3]) {
            await breakJob(api, 'songs-import', { attempt })
          }
        })(),
      ])
      expect(answer.status()).toBe(503)
      expect(await answer.json()).toMatchObject({ error: 'heavy_job_stopped' })
      failed = round
      return operator.stop()
    })
  })

  await test.step('tried again, it does its work', async () => {
    await run(failed)
    await check(failed)
  })
})

test('what a feature loads at its first use holds no slide', async () => {
  await expectSlidesFirst('The Mixer’s tools, first used', async () => {
    await server.stop()
    await server.start(env())
    const operator = await startOperator(server, api, shownSong)
    await answerOf(
      await api.post('/api/mixing/tools/recording_list', { data: {} }),
    )
    return operator.stop()
  })
})

/** What a page may ask for as it opens, and words the library's songs hold. */
const PAGES = [
  '/api/roles',
  '/api/users',
  '/api/categories',
  '/api/schedules',
  '/api/song-tags',
  '/api/song-bookmarks',
  '/api/bible/translations',
  '/api/screens',
]
const WORDS =
  'Domnul Isus har cer iubire slavă cruce pace inimă viață lumină'.split(' ')

test('dozens of searches and pages asked for in one moment hold no slide', async () => {
  await expectSlidesFirst('Many requests at once', async () => {
    const operator = await startOperator(server, api, shownSong)
    for (let round = 0; round < 5; round++) {
      // Each search is a new one: nothing kept from the one before.
      const searches = Array.from(
        { length: 6 },
        (_, i) =>
          `/api/songs/search?q=${encodeURIComponent(`${WORDS[i]} ${WORDS[round + 6]}`)}`,
      )
      const pages = Array.from({ length: 10 }, () => PAGES).flat()
      const answers = await Promise.all(
        [...searches, ...pages].map((path) => api.get(path)),
      )
      expect(answers.filter((answer) => !answer.ok())).toEqual([])
    }
    return operator.stop()
  })
})

test('a crash under every heavy job offers the slide that was on the screens; a close offers none', async () => {
  const showSlide = async (slideIndex: number) =>
    (
      await answerOf<{ updatedAt: number }>(
        await api.post('/api/presentation/temporary-song', {
          data: { songId: shownSong, slideIndex },
        }),
      )
    ).updatedAt
  const savedRow = (id: 1 | 2) =>
    readRow<{ content: string | null; updatedAt: number } | undefined>(
      server.databasePath,
      'SELECT temporary_content AS content, updated_at AS updatedAt FROM presentation_state WHERE id = ?',
      id,
    )
  const offer = async () =>
    answerOf<{ shownAt: number } | null>(
      await api.get('/api/presentation/interrupted'),
    )
  /**
   * Slides change while every job works, each once the one before is saved;
   * the last is on the screens for no time at all when `end` ends the server.
   * Answers when the last two came, and how long each took to be saved.
   */
  async function endAmidJobs(round: string, end: () => Promise<void>) {
    for (const job of jobs) await job.prepare?.(`${round} ${nameOf(job)}`)
    // Cut off with the server, most of them.
    const ends = Promise.allSettled(
      jobs.map((job) => job.run(`${round} ${nameOf(job)}`)),
    )
    const savedAfter: number[] = []
    let shownAt = 0
    for (let slide = 0; slide < 30; slide++) {
      shownAt = await showSlide(slide % 3)
      while (savedRow(1)?.updatedAt !== shownAt) {
        expect(Date.now() - shownAt, 'a slide not saved').toBeLessThan(15_000)
        await new Promise((resolve) => setTimeout(resolve, 5))
      }
      savedAfter.push(Date.now() - shownAt)
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    expect(await runningJobs(api), 'the jobs are at work').not.toEqual([])
    const last = await showSlide(0)
    await end()
    await ends
    // biome-ignore lint/suspicious/noConsole: the measured times, in the run's log
    console.log(
      `${round}: slides saved after ${middle(savedAfter)} ms (at worst ${worst(savedAfter)})`,
    )
    return { shownAt, last }
  }

  await test.step('a crash', async () => {
    const { shownAt, last } = await endAmidJobs('Crash', () => server.crash())
    await server.start(env())
    expect([shownAt, last]).toContain((await offer())?.shownAt)
    // The screens' own row is empty, and the slide is in the one beside it.
    await expect.poll(() => savedRow(1)?.content).toBeNull()
    expect([shownAt, last]).toContain(savedRow(2)?.updatedAt)
  })

  await test.step('a close', async () => {
    await endAmidJobs('Close', () => server.stop())
    expect(savedRow(1)?.content).toBeNull()
    expect(savedRow(2)).toBeUndefined()
    await server.start(env())
    expect(await offer()).toBeNull()
  })
})
