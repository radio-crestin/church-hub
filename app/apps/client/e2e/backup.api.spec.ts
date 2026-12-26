import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

import { clearNotifications } from './helpers/song-folder-source'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'

/**
 * Google Drive backup authenticates through the ChurchHub OAuth worker (the
 * same Cloudflare worker the YouTube flow uses) — no Google credentials live
 * in the app. Full round-trips need a real Google account, so these tests
 * exercise the API contract and the not-connected states (what a fresh CI
 * machine is in). The connect/upload/restore flow is verified manually with a
 * real account (see the PR test plan).
 */
test.describe('Backup - API', () => {
  test('the cloud backup reports, configures, clamps retention and fails cleanly when not connected', async ({
    request,
  }) => {
    await test.step('status exposes configuration + connection flags', async () => {
      const response = await request.get('/api/backup/status')
      expect(response.status()).toBe(200)

      const json = await response.json()
      expect(json).toHaveProperty('data')
      for (const key of [
        'configured',
        'connected',
        'driveReady',
        'requiresReconnect',
        'email',
        'autoBackupEnabled',
        'intervalHours',
        'maxBackups',
        'lastBackupAt',
        'localBackupPath',
        'lastLocalBackupAt',
        'storage',
      ]) {
        expect(json.data).toHaveProperty(key)
      }
      // No Google account connected in CI/test env.
      expect(json.data.connected).toBe(false)
      expect(json.data.driveReady).toBe(false)
      // Storage quota can only be read from a connected Drive.
      expect(json.data.storage).toBeNull()
    })
    await test.step('connect returns the OAuth worker authorization URL', async () => {
      const response = await request.get('/api/backup/google/connect')
      expect(response.status()).toBe(200)
      const json = await response.json()
      expect(typeof json.data.authUrl).toBe('string')
      // The URL points at the worker's Drive flow and redirects back to the
      // local callback with the tokens.
      expect(json.data.authUrl).toContain('/auth/drive')
      expect(json.data.authUrl).toContain('mode=redirect')
      expect(json.data.authUrl).toContain(
        encodeURIComponent('/api/backup/google/callback'),
      )
    })
    await test.step('disconnect succeeds (idempotent)', async () => {
      const response = await request.post('/api/backup/google/disconnect')
      expect(response.status()).toBe(200)
      const json = await response.json()
      expect(json.data.success).toBe(true)
    })
    await test.step('config can be read and updated', async () => {
      const updated = await request.put('/api/backup/config', {
        data: { autoBackupEnabled: true, intervalHours: 12 },
      })
      expect(updated.status()).toBe(200)
      const updatedJson = await updated.json()
      expect(updatedJson.data.autoBackupEnabled).toBe(true)
      expect(updatedJson.data.intervalHours).toBe(12)

      const reset = await request.put('/api/backup/config', {
        data: { autoBackupEnabled: false, intervalHours: 24 },
      })
      expect(reset.status()).toBe(200)
      const resetJson = await reset.json()
      expect(resetJson.data.autoBackupEnabled).toBe(false)
      expect(resetJson.data.intervalHours).toBe(24)
    })
    await test.step('retention (maxBackups) can be updated and is clamped', async () => {
      const updated = await request.put('/api/backup/config', {
        data: { maxBackups: 7 },
      })
      expect(updated.status()).toBe(200)
      expect((await updated.json()).data.maxBackups).toBe(7)

      // Values above the cap are clamped to 50.
      const clamped = await request.put('/api/backup/config', {
        data: { maxBackups: 999 },
      })
      expect((await clamped.json()).data.maxBackups).toBe(50)

      // Values below 1 are ignored (config unchanged).
      const ignored = await request.put('/api/backup/config', {
        data: { maxBackups: 0 },
      })
      expect((await ignored.json()).data.maxBackups).toBe(50)

      // Reset to the default.
      const reset = await request.put('/api/backup/config', {
        data: { maxBackups: 5 },
      })
      expect((await reset.json()).data.maxBackups).toBe(5)
    })
    await test.step('backup now fails cleanly when not connected', async () => {
      const response = await request.post('/api/backup/now')
      expect(response.status()).toBe(400)
      const json = await response.json()
      expect(json).toHaveProperty('error')
    })
    await test.step('list fails cleanly when not connected', async () => {
      const response = await request.get('/api/backup/list')
      expect(response.status()).toBe(400)
      const json = await response.json()
      expect(json).toHaveProperty('error')
    })
    await test.step('restore requires a fileId', async () => {
      const response = await request.post('/api/backup/restore', { data: {} })
      expect(response.status()).toBe(400)
      const json = await response.json()
      expect(json.error).toBeTruthy()
    })
    await test.step('inspect requires a fileId', async () => {
      const response = await request.post('/api/backup/inspect', { data: {} })
      expect(response.status()).toBe(400)
      const json = await response.json()
      expect(json.error).toBeTruthy()
    })
    await test.step('inspect fails cleanly when not connected', async () => {
      const response = await request.post('/api/backup/inspect', {
        data: { fileId: 'nonexistent-file-id' },
      })
      expect(response.status()).toBe(400)
      const json = await response.json()
      expect(json).toHaveProperty('error')
    })
  })
})

/**
 * Local backups need no Google account, so unlike the Drive flow the whole
 * round-trip is exercised here: point the app at a temp folder, back up, list,
 * delete.
 */
test.describe('Backup - local', () => {
  let folder: string

  test.beforeEach(() => {
    folder = makeTempDir('church-hub-e2e-backup-')
  })

  test.afterEach(async ({ request }) => {
    await request.put('/api/backup/config', { data: { localBackupPath: null } })
    await clearNotifications(request)
    removeTempDir(folder)
  })

  test('local backups are written, listed, deleted and pruned in the configured folder, never at a relative path or outside the backup naming', async ({
    request,
  }) => {
    // Four backups, each a snapshot, VACUUM and quick_check of the ~100 MB
    // test database (5-7 s on a busy machine): more than the default 30 s.
    test.slow()
    await test.step('local backups are written, listed, deleted and pruned in the configured folder', async () => {
      await test.step('writes, lists and deletes a backup in the configured folder', async () => {
        const configured = await request.put('/api/backup/config', {
          data: { localBackupPath: folder },
        })
        expect(configured.status()).toBe(200)
        expect((await configured.json()).data.localBackupPath).toBe(folder)

        const created = await request.post('/api/backup/local/now')
        expect(created.status()).toBe(200)
        const createdJson = await created.json()
        expect(createdJson.data.success).toBe(true)
        expect(createdJson.data.path).toContain(folder)

        // The file really landed on disk, not just in the response.
        const onDisk = readdirSync(folder).filter((name) =>
          name.endsWith('.db'),
        )
        expect(onDisk.length).toBe(1)

        const listed = await request.get('/api/backup/local/list')
        expect(listed.status()).toBe(200)
        const backups = (await listed.json()).data.backups
        expect(backups.length).toBe(1)
        expect(backups[0].name).toBe(onDisk[0])
        expect(backups[0].sizeBytes).toBeGreaterThan(0)

        const deleted = await request.post('/api/backup/local/delete', {
          data: { fileName: backups[0].name },
        })
        expect(deleted.status()).toBe(200)
        expect((await deleted.json()).data.success).toBe(true)
        expect(
          readdirSync(folder).filter((n) => n.endsWith('.db')).length,
        ).toBe(0)
      })
      await test.step('retention prunes older local backups', async () => {
        await request.put('/api/backup/config', {
          data: { localBackupPath: folder, maxBackups: 2 },
        })

        for (let i = 0; i < 3; i++) {
          const response = await request.post('/api/backup/local/now')
          expect(response.status()).toBe(200)
          // Backup file names carry a millisecond timestamp; a small gap keeps
          // them distinct.
          await new Promise((resolve) => setTimeout(resolve, 1100))
        }

        const listed = await request.get('/api/backup/local/list')
        expect((await listed.json()).data.backups.length).toBe(2)

        await request.put('/api/backup/config', { data: { maxBackups: 5 } })
      })
    })
    await test.step('local backups refuse relative paths and names outside the backup naming', async () => {
      await test.step('a relative path is refused so backups never land in the CWD', async () => {
        await request.put('/api/backup/config', {
          data: { localBackupPath: 'relative/backups' },
        })

        const response = await request.post('/api/backup/local/now')
        expect(response.status()).toBe(400)
        expect((await response.json()).error).toBe('no_local_path')
      })
      await test.step('delete refuses names outside the backup naming convention', async () => {
        await request.put('/api/backup/config', {
          data: { localBackupPath: folder },
        })

        for (const fileName of [
          '../../etc/hosts',
          'notes.txt',
          'church-hub-backup-v1.db/../x',
        ]) {
          const response = await request.post('/api/backup/local/delete', {
            data: { fileName },
          })
          expect(response.status()).toBe(400)
          expect((await response.json()).error).toBe('invalid_file_name')
        }

        const missingName = await request.post('/api/backup/local/delete', {
          data: {},
        })
        expect(missingName.status()).toBe(400)
      })
      await test.step('restore refuses sources outside the backup naming convention', async () => {
        await request.put('/api/backup/config', {
          data: { localBackupPath: folder },
        })

        const cases: { data: Record<string, string>; error: string }[] = [
          { data: {}, error: 'no_source' },
          { data: { fileName: '../../etc/hosts' }, error: 'invalid_file_name' },
          { data: { fileName: 'notes.txt' }, error: 'invalid_file_name' },
          {
            data: { path: 'relative/church-hub-backup-v1-2026-01-01.db' },
            error: 'path_not_absolute',
          },
          { data: { path: '/etc/hosts' }, error: 'invalid_file_name' },
        ]

        for (const { data, error } of cases) {
          const response = await request.post('/api/backup/local/restore', {
            data,
          })
          expect(response.status()).toBe(400)
          expect((await response.json()).error).toBe(error)
        }
      })
    })
  })

  /**
   * A restore swaps the live database out, so these tests restore a backup the
   * test itself just made — the file is byte-for-byte the database already in
   * use, which exercises the whole close/copy/reopen path without changing any
   * data. The assertion that matters is that the server still answers queries
   * afterwards: that is what proves the connection was reopened in-process
   * rather than left closed.
   */
  test('local backups restore, and a restore that fails partway keeps the old database open', async ({
    request,
  }) => {
    await test.step('restores a backup from the configured folder', async () => {
      await request.put('/api/backup/config', {
        data: { localBackupPath: folder },
      })
      expect((await request.post('/api/backup/local/now')).status()).toBe(200)

      const backups = (
        await (await request.get('/api/backup/local/list')).json()
      ).data.backups
      expect(backups.length).toBe(1)

      const restored = await request.post('/api/backup/local/restore', {
        data: { fileName: backups[0].name },
      })
      expect(restored.status()).toBe(200)
      const json = (await restored.json()).data
      expect(json.success).toBe(true)
      expect(json.requiresRestart).toBe(false)

      // The database reopened — a real query still works.
      const alive = await request.get('/api/backup/local/list')
      expect(alive.status()).toBe(200)
    })
    await test.step('a restore that fails partway keeps the old database open', async () => {
      await request.put('/api/backup/config', {
        data: { localBackupPath: folder, maxBackups: 5 },
      })
      // A change made before the restore: the data the failed restore must keep.
      await request.put('/api/backup/config', { data: { maxBackups: 7 } })

      // The SQLite header passes the import's check; the rest is not a database.
      const fileName = 'church-hub-backup-v0.0.0-2026-01-01T00-00-00-000Z.db'
      writeFileSync(
        join(folder, fileName),
        Buffer.concat([
          Buffer.from('SQLite format 3\0'),
          Buffer.alloc(4096, 0xab),
        ]),
      )

      const failed = await request.post('/api/backup/local/restore', {
        data: { fileName },
      })
      expect(failed.status()).toBe(400)
      expect((await failed.json()).error).toBe('Failed to import database')

      // Still answering, with the data from before the restore.
      const config = await request.get('/api/backup/config')
      expect(config.status()).toBe(200)
      expect((await config.json()).data.maxBackups).toBe(7)
    })
  })

  /**
   * A backup that looks like SQLite but isn't one gets copied over app.db
   * and only fails when the database is reopened, after the live one was
   * closed (Windows' file lock failed at the same point, T-145). The server
   * must reopen the database it had, not stay without one until restart.
   */
})
