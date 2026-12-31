import { expect, test } from '@playwright/test'

import {
  addNotes,
  addProgram,
  ChurchComputer,
  NOTES_ADDED,
  notes,
  setTimer,
  slides,
  songRow,
  TIMER_SET,
  timer,
} from './helpers/church-computer'
import { churchRow } from './helpers/church-row'
import { FakeS3 } from './helpers/fake-s3'
import { serviceRefusingChanges } from './helpers/service-refusing-changes'
import { SyncService } from './helpers/sync-service'

/**
 * Real released versions of the app in one church with this one, through
 * its cloud (CH-477, docs/sync-format.md): each as its tag has it, on made-up data,
 * with edits on both sides. An older computer never takes anything away here,
 * and once it is updated it has everything and its own edits go out.
 *
 * A version leaves the list once the service refuses its sync format.
 */
const VERSIONS = ['0.1.118', '0.1.127']

/**
 * Those that join their own edit with the church's row, and don't know a
 * note: v0.1.127 has no place for one, v0.1.130 keeps it beside the row.
 */
const JOINING_VERSIONS = ['0.1.127', '0.1.130']

test.describe
  .serial('Released versions through the church’s cloud', () => {
    test.setTimeout(400_000)
    const s3 = new FakeS3()
    const service = new SyncService()
    const now = new ChurchComputer(600, () => ({}))
    let church: { churchId: string; readUrl: string }

    test.beforeAll(async () => {
      await s3.start()
      await Promise.all([service.start(s3.endpoint), now.startSmall()])
      await now.start()
      const connected = await now.api.post('/api/sync/cloud', {
        data: { serviceUrl: service.url },
      })
      church = (await connected.json()).data
      await now.synced()
    })
    test.afterAll(async () => {
      await now.server.dispose()
      await service.dispose()
      await s3.stop()
    })

    /** The church's own computer, on that version, as another of its devices. */
    async function join(computer: ChurchComputer, version: string) {
      await computer.startSmall(version)
      const [admin] = now.all('SELECT id FROM users WHERE is_super_admin = 1')
      const device = (await now.save('/api/sync/cloud/devices', {
        userId: admin?.id,
        name: `v${version}`,
      })) as unknown as { deviceId?: string; id?: string; token: string }
      computer.change((db) => {
        db.prepare(
          `INSERT INTO cloud_sync (id, service_url, church_id, read_url, device_id, server_token, seq)
           VALUES (1, ?, ?, ?, ?, ?, 0)`,
        ).run(
          service.url,
          church.churchId,
          church.readUrl,
          String(device.deviceId ?? device.id),
          device.token,
        )
        db.exec(
          "INSERT INTO sync_config (transport, sync_enabled) VALUES ('cloud', 1)",
        )
      })
      await computer.start(version)
      await computer.synced()
    }

    for (const version of VERSIONS) {
      test(`v${version} syncs both ways, takes nothing away here, and has everything once updated`, async () => {
        const old = new ChurchComputer(601, () => ({}))
        try {
          const song = await now.save('/api/songs', {
            title: `Song for v${version}`,
            slides: slides('one', 'two'),
          })
          const songUuid = now.uuid('songs', song.id)
          const program = await addProgram(now, `Program for v${version}`)
          setTimer(now, program.id)
          await addNotes(now, program.id)
          await now.synced()
          await join(old, version)
          expect(songRow(old, songUuid)?.title).toBe(`Song for v${version}`)

          // It doesn't know blank screens: it walks over them all the same,
          // in step with this one, and shows nothing.
          const shown = []
          for (const step of [0, 1, 2]) {
            const { temporaryContent } = (await old.save(
              `/api/schedules/${old.id('schedules', program.uuid)}/steps/${step}/present`,
              {},
            )) as unknown as {
              temporaryContent: {
                data: { content: string; scheduleItemIndex: number }
              }
            }
            const { content, scheduleItemIndex } = temporaryContent.data
            shown.push([scheduleItemIndex, content])
          }
          expect(shown).toEqual([
            [0, 'welcome'],
            [1, ''],
            [2, 'timer'],
          ])
          await old.save('/api/presentation/stop', {})

          // A setting and a kept version of the song, unknown to v0.1.118.
          await now.save('/api/settings/app_settings', {
            key: 'song_sources_off',
            value: `["${version}"]`,
          })
          now.change((db) => {
            db.prepare(
              `INSERT INTO sync_other_versions (entity_type, entity_uuid, versions)
               VALUES ('song', ?, ?)`,
            ).run(
              songUuid,
              JSON.stringify([
                {
                  id: `kept-${version}`,
                  device: 'A phone',
                  savedAt: 1,
                  shown: { device: 'A computer', savedAt: 2 },
                  fields: { title: 'Its other title' },
                },
              ]),
            )
            db.prepare(
              'UPDATE songs SET updated_at = max(unixepoch(), updated_at + 1) WHERE uuid = ?',
            ).run(songUuid)
          })
          await now.synced()
          await old.synced()

          // Edits on both sides, each reaching the other.
          await old.save('/api/schedules', {
            id: old.id('schedules', program.uuid),
            title: 'Program edited on the old one',
          })
          await now.aSecondAfter('songs', songUuid)
          await old.save('/api/songs', {
            id: old.id('songs', songUuid),
            title: 'Song edited on the old one',
          })
          await old.synced()
          await now.synced()
          const kept = (computer: ChurchComputer) =>
            computer.all(
              `SELECT versions ->> '$[0].id' AS id FROM sync_other_versions WHERE entity_uuid = ?`,
              songUuid,
            )
          expect(songRow(now, songUuid)?.title).toBe(
            'Song edited on the old one',
          )
          expect(kept(now)).toEqual([{ id: `kept-${version}` }])
          expect(timer(now, program.uuid)).toEqual(TIMER_SET)
          expect(notes(now, program.uuid)).toEqual(NOTES_ADDED)

          // Too old for the service: told so, and its edit waits.
          await service.dispose()
          await service.start(s3.endpoint, { SYNC_LOWEST_FORMAT: '2' })
          const songsThere = old.all('SELECT uuid FROM songs').length
          await old.aSecondAfter('schedules', program.uuid)
          await old.save('/api/schedules', {
            id: old.id('schedules', program.uuid),
            title: 'Edited while refused',
          })
          for (let i = 0; i < 2; i++) {
            expect(await old.syncNow()).toContain('too old to sync')
          }
          expect(old.pending()).toBe(1)
          expect(old.all('SELECT uuid FROM songs').length).toBe(songsThere)
          expect(old.all('SELECT church_id FROM cloud_sync').length).toBe(1)
          await now.aSecondAfter('songs', songUuid)
          await now.save('/api/songs', {
            id: song.id,
            title: 'Song edited here',
          })
          await now.synced()

          // Updated: its edit goes out, and it has what it skipped.
          await old.server.crash()
          await old.start()
          await old.synced()
          await now.synced()
          for (const computer of [old, now]) {
            expect(
              computer.all(
                'SELECT title FROM schedules WHERE uuid = ?',
                program.uuid,
              ),
            ).toEqual([{ title: 'Edited while refused' }])
            expect(songRow(computer, songUuid)?.title).toBe('Song edited here')
            expect(kept(computer)).toEqual([{ id: `kept-${version}` }])
            expect(timer(computer, program.uuid)).toEqual(TIMER_SET)
            expect(notes(computer, program.uuid)).toEqual(NOTES_ADDED)
            expect(
              computer.all(
                "SELECT value FROM app_settings WHERE key = 'song_sources_off'",
              ),
            ).toEqual([{ value: `["${version}"]` }])
          }
        } finally {
          await old.server.dispose()
          await service.dispose()
          await service.start(s3.endpoint)
        }
      })
    }

    for (const version of JOINING_VERSIONS) {
      test(`an edit v${version} still had to send, joined there with what others changed, takes no notes away once updated, and a note cleared then is gone`, async () => {
        const old = new ChurchComputer(601, () => ({}))
        const title = 'Program noted on a newer computer'
        const program = await addProgram(now, title)
        setTimer(now, program.id)
        await addNotes(now, program.id)
        await now.synced()
        const inDatabase = (computer: ChurchComputer) =>
          computer.all(
            'SELECT title, description FROM schedules WHERE uuid = ?',
            program.uuid,
          )
        const cut = await serviceRefusingChanges(service.url)
        const reaches = (serviceUrl: string) =>
          old.change((db) =>
            db.prepare('UPDATE cloud_sync SET service_url = ?').run(serviceUrl),
          )
        try {
          await join(old, version)
          reaches(cut.url)
          await old.save('/api/schedules', {
            id: old.id('schedules', program.uuid),
            title: 'Edited while it can’t send',
          })
          await now.save('/api/schedules', {
            id: program.id,
            title,
            description: 'Changed here meanwhile',
          })
          await now.synced()
          // It still reads the church: its edit now stands on the newer row,
          // whose notes it doesn't know.
          const joined = [
            {
              title: 'Edited while it can’t send',
              description: 'Changed here meanwhile',
            },
          ]
          await expect
            .poll(async () => {
              expect(await old.syncNow()).not.toBeNull()
              return inDatabase(old)
            })
            .toEqual(joined)
          expect(old.pending()).toBe(1)

          await old.server.crash()
          reaches(service.url)
          await old.start()
          await old.synced()
          await now.synced()
          for (const computer of [old, now]) {
            expect(inDatabase(computer)).toEqual(joined)
            expect(timer(computer, program.uuid)).toEqual(TIMER_SET)
            expect(notes(computer, program.uuid)).toEqual(NOTES_ADDED)
          }
          const { data } = await churchRow<{
            uuid: string
            items: { note?: string | null }[]
          }>(church.readUrl, program.uuid)
          expect(data.items.map(({ note }) => note ?? null)).toEqual(
            NOTES_ADDED.map(({ note }) => note),
          )

          // A note taken off on purpose there is gone everywhere.
          const [, , last] = old.all(
            'SELECT id FROM schedule_items WHERE schedule_id = ? ORDER BY sort_order',
            old.id('schedules', program.uuid),
          )
          const cleared = await old.api.put(
            `/api/schedules/${old.id('schedules', program.uuid)}/items/${last?.id}/note`,
            { data: { note: null } },
          )
          expect(cleared.ok(), await cleared.text()).toBe(true)
          await old.synced()
          await now.synced()
          expect(notes(now, program.uuid)).toEqual(
            NOTES_ADDED.with(2, { type: 'announcement', note: null }),
          )
        } finally {
          await old.server.dispose()
          cut.close()
        }
      })
    }

    test('a computer updated one version at a time has what the first one skipped, and its edit removes none of it', async () => {
      const old = new ChurchComputer(601, () => ({}))
      const kept = (computer: ChurchComputer) =>
        computer.all(
          `SELECT versions ->> '$[0].id' AS id FROM sync_other_versions WHERE entity_uuid = ?`,
          songUuid,
        )
      const song = await now.save('/api/songs', {
        title: 'Song with a kept version',
        slides: slides('one'),
      })
      const songUuid = now.uuid('songs', song.id)
      now.change((db) =>
        db
          .prepare(
            `INSERT INTO sync_other_versions (entity_type, entity_uuid, versions)
             VALUES ('song', ?, ?)`,
          )
          .run(
            songUuid,
            JSON.stringify([
              {
                id: 'kept-in-steps',
                device: 'A phone',
                savedAt: 1,
                shown: { device: 'A computer', savedAt: 2 },
                fields: { title: 'Its other title' },
              },
            ]),
          ),
      )
      await now.save('/api/songs', { id: song.id, title: 'Song kept twice' })
      await now.synced()
      try {
        // v0.1.118 skips the kept version, and v0.1.127 doesn't read it again.
        await join(old, '0.1.118')
        for (const version of ['0.1.127', undefined]) {
          await old.server.crash()
          await old.start(version)
          await old.synced()
        }
        expect(kept(old)).toEqual([{ id: 'kept-in-steps' }])

        await now.aSecondAfter('songs', songUuid)
        await old.save('/api/songs', {
          id: old.id('songs', songUuid),
          title: 'Edited once updated',
        })
        await old.synced()
        await now.synced()
        expect(songRow(now, songUuid)?.title).toBe('Edited once updated')
        for (const computer of [old, now]) {
          expect(kept(computer)).toEqual([{ id: 'kept-in-steps' }])
        }
      } finally {
        await old.server.dispose()
      }
    })
  })
