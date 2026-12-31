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
import { FakeS3 } from './helpers/fake-s3'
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
          await now.synced()
          await join(old, version)
          expect(songRow(old, songUuid)?.title).toBe(`Song for v${version}`)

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

          // Too old for the service: told so, and its edit waits.
          await service.dispose()
          await service.start(s3.endpoint, { SYNC_LOWEST_FORMAT: '2' })
          const songsThere = old.all('SELECT uuid FROM songs').length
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
  })
