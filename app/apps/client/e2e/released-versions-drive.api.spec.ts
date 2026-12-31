import { gunzipSync } from 'node:zlib'
import { expect, test } from '@playwright/test'

import {
  addProgram,
  ChurchComputer,
  setTimer,
  slides,
  songRow,
  TIMER_SET,
  timer,
} from './helpers/church-computer'
import { FakeDrive } from './helpers/fake-drive'

/**
 * Real released versions of the app in one church with this one, through
 * Google Drive (CH-477, docs/sync-format.md): each as its tag has it, on made-up data,
 * with edits on both sides. An older computer never takes anything away here,
 * and once it is updated it has everything and its own edits go out.
 *
 * v0.1.102 is what churches are offered; it syncs this way only.
 */
const VERSIONS = ['0.1.102']

/** Drive's one library file (server: LIBRARY_FILE_NAME). */
const DRIVE_FILE = 'church-hub-sync-library-v1.json.gz'

/** Its Google account connected, and its sync turned on. */
async function connect(computer: ChurchComputer, version?: string) {
  computer.change((db) =>
    db
      .prepare(
        "INSERT INTO google_drive_auth (access_token, refresh_token, expires_at, email) VALUES ('ya29.e2e', '1//e2e', ?, 'e2e@example.com')",
      )
      .run(Math.floor(Date.now() / 1000) + 86_400),
  )
  await computer.start(version)
  const on = await computer.api.put('/api/sync/config', {
    data: { syncEnabled: true },
  })
  expect(on.ok()).toBe(true)
}

test.describe('Released versions through Google Drive', () => {
  test.setTimeout(400_000)
  const drive = new FakeDrive()
  const env = () => ({ DRIVE_API_ORIGIN: drive.url })
  const now = new ChurchComputer(600, env)
  const inDrive = () =>
    JSON.parse(
      gunzipSync(drive.contentsOf(DRIVE_FILE) as Buffer).toString('utf8'),
    ) as { schemaVersion: number }

  test.beforeAll(() => drive.start())
  test.afterAll(async () => {
    await now.server.dispose()
    await drive.stop()
  })

  for (const version of VERSIONS) {
    test(`v${version} stops syncing once this version joined, takes nothing away, and has everything once updated`, async () => {
      const old = new ChurchComputer(601, env)
      try {
        await Promise.all([old.startSmall(version), now.startSmall()])
        await connect(old, version)
        const song = await old.save('/api/songs', {
          title: 'Shared song',
          slides: slides('one', 'two'),
        })
        const songUuid = old.uuid('songs', song.id)
        const program = await addProgram(old, 'Shared program')
        await expect
          .poll(async () => {
            await old.syncNow()
            return drive.contentsOf(DRIVE_FILE) ? old.pending() : null
          })
          .toBe(0)
        expect(inDrive().schemaVersion).toBe(1)

        // This version joins, and adds what the older one doesn't know.
        await connect(now)
        await now.synced()
        expect(songRow(now, songUuid)?.title).toBe('Shared song')
        now.change((db) =>
          db
            .prepare(
              `UPDATE songs SET alternate_titles = '["Other name"]' WHERE uuid = ?`,
            )
            .run(songUuid),
        )
        setTimer(now, now.id('schedules', program.uuid))
        await now.synced()
        expect(inDrive().schemaVersion).toBe(2)

        // The older one is told, keeps its edits and leaves the file alone.
        const songsThere = old.all('SELECT uuid FROM songs').length
        const file = drive.contentsOf(DRIVE_FILE)
        await now.aSecondAfter('songs', songUuid)
        await old.save('/api/songs', {
          id: song.id,
          title: 'Edited on the old one',
        })
        await old.save('/api/schedules', {
          id: program.id,
          title: 'Program edited on the old one',
        })
        for (let i = 0; i < 2; i++) {
          expect(await old.syncNow()).toContain('update the app to sync')
        }
        expect(old.pending()).toBe(2)
        expect(old.all('SELECT uuid FROM songs').length).toBe(songsThere)
        expect(drive.contentsOf(DRIVE_FILE)).toBe(file)

        // Updated: its edits go out, and it has what it didn't know.
        await old.server.crash()
        await old.start()
        await old.synced()
        await now.synced()
        for (const computer of [old, now]) {
          expect(songRow(computer, songUuid)).toEqual({
            title: 'Edited on the old one',
            names: '["Other name"]',
          })
          expect(timer(computer, program.uuid)).toEqual(TIMER_SET)
          expect(
            computer.all(
              'SELECT title FROM schedules WHERE uuid = ?',
              program.uuid,
            ),
          ).toEqual([{ title: 'Program edited on the old one' }])
        }

        // The first sync after an update waits for a service to end.
        await now.save('/api/presentation/temporary-song', {
          songId: now.id('songs', songUuid),
        })
        now.change((db) =>
          db.exec(
            "UPDATE sync_known_names SET names = '[]' WHERE transport = 'drive'",
          ),
        )
        await now.save('/api/songs', {
          id: now.id('songs', songUuid),
          title: 'Edited in the service',
        })
        const before = drive.contentsOf(DRIVE_FILE)
        expect(await now.syncNow()).toBeNull()
        expect(now.pending()).toBe(1)
        expect(drive.contentsOf(DRIVE_FILE)).toBe(before)
        expect((await now.api.post('/api/presentation/stop')).ok()).toBe(true)
        await now.synced()
        expect(drive.contentsOf(DRIVE_FILE)).not.toBe(before)
      } finally {
        await old.server.dispose()
      }
    })
  }
})

test.describe('A computer updated one version at a time, through Google Drive', () => {
  test.setTimeout(400_000)
  const drive = new FakeDrive()
  const env = () => ({ DRIVE_API_ORIGIN: drive.url })
  const first = new ChurchComputer(600, env)
  const steps = new ChurchComputer(601, env)
  const NAMES = '["Other name"]'

  test.beforeAll(() => drive.start())
  test.afterAll(async () => {
    await first.server.dispose()
    await steps.server.dispose()
    await drive.stop()
  })

  /** A song and a program with details v0.1.102 doesn't know. */
  async function addDetailed(title: string) {
    const song = await first.save('/api/songs', {
      title,
      slides: slides('one'),
    })
    const songUuid = first.uuid('songs', song.id)
    const program = await addProgram(first, title)
    first.change((db) =>
      db
        .prepare('UPDATE songs SET alternate_titles = ? WHERE uuid = ?')
        .run(NAMES, songUuid),
    )
    setTimer(first, program.id)
    return { songUuid, programUuid: program.uuid }
  }
  type Detailed = Awaited<ReturnType<typeof addDetailed>>

  async function rename({ songUuid, programUuid }: Detailed, title: string) {
    await steps.aSecondAfter('songs', songUuid)
    await steps.aSecondAfter('schedules', programUuid)
    await steps.save('/api/songs', {
      id: steps.id('songs', songUuid),
      title,
    })
    await steps.save('/api/schedules', {
      id: steps.id('schedules', programUuid),
      title,
    })
  }

  function expectDetails({ songUuid, programUuid }: Detailed, title: string) {
    for (const computer of [steps, first]) {
      expect(songRow(computer, songUuid)).toEqual({ title, names: NAMES })
      expect(timer(computer, programUuid)).toEqual(TIMER_SET)
      expect(
        computer.all('SELECT title FROM schedules WHERE uuid = ?', programUuid),
      ).toEqual([{ title }])
    }
  }

  test('has what v0.1.102 skipped, and no edit of its own removes any, one that waited neither', async () => {
    await Promise.all([
      first.startSmall('0.1.127'),
      steps.startSmall('0.1.102'),
    ])
    await connect(first, '0.1.127')
    const untouched = await addDetailed('Untouched')
    const waiting = await addDetailed('Not renamed yet')
    await first.synced()
    await connect(steps, '0.1.102')
    await steps.synced()

    // v0.1.127 knows these details, never reads again what was skipped, and
    // writes them to the file as empty. Two edits there wait for the update.
    await steps.server.crash()
    await steps.start('0.1.127')
    await steps.synced()
    await rename(waiting, 'Renamed before the update')
    await steps.server.crash()
    expect(steps.pending()).toBe(2)

    // It syncs before the computer that still holds them.
    await steps.start()
    await steps.synced()
    await first.server.crash()
    await first.start()
    await first.synced()
    await steps.synced()
    expectDetails(untouched, 'Untouched')
    expectDetails(waiting, 'Renamed before the update')

    await rename(untouched, 'Renamed once updated')
    await steps.synced()
    await first.synced()
    expectDetails(untouched, 'Renamed once updated')
  })
})
