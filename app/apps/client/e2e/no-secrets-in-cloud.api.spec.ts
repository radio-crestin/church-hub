import { hkdfSync } from 'node:crypto'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { createGunzip } from 'node:zlib'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeDrive } from './helpers/fake-drive'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { followSignIn } from './helpers/follow-sign-in'
import {
  SECRETS,
  toPlainTextShape,
  withDatabase,
} from './helpers/plain-secrets'
import { openSealed } from './helpers/sealed-secrets'
import { SyncService } from './helpers/sync-service'
import { createDecryptStream } from '../../server/src/service/backup/cloud/cipher/createDecryptStream'

/**
 * Saved sign-ins, keys and passwords never leave the computer: a Church Hub
 * Cloud backup and a Google Drive backup hold none of them, neither in plain
 * text nor sealed. Every secret the app keeps is seeded as a known canary;
 * the specs read exactly what was uploaded. Restoring a cloud backup keeps
 * this computer's own sign-ins (users, the cloud backup account) and lists
 * everything else to set up again.
 */

test.describe.configure({ mode: 'serial', timeout: 600_000 })

const BUCKET = 'church-hub-backups'
const KEY_SECRET = 'e2e-backup-key-secret'
const ACCOUNT = { sub: 'google-no-secrets', email: 'no.secrets@example.com' }
const SLOW = { timeout: 300_000 }

const s3 = new FakeS3()
const google = new FakeGoogle()
const drive = new FakeDrive()
const service = new SyncService()
const server = new ExtraServer()
let api: APIRequestContext

/** Which canaries, or sealed values, the bytes still hold. */
function secretsIn(bytes: Buffer): string[] {
  const found = Object.entries(SECRETS)
    .filter(([, secret]) => bytes.includes(Buffer.from(secret)))
    .map(([name]) => name)
  if (bytes.includes(Buffer.from('enc:v1:'))) found.push('a sealed value')
  return found
}

/** The account key, derived the way the backup service does (HKDF of its secret and the Google sub). */
const accountKey = () =>
  Buffer.from(
    hkdfSync(
      'sha256',
      KEY_SECRET,
      Buffer.alloc(0),
      `church-hub-backup-account-key-v1:${ACCOUNT.sub}`,
      32,
    ),
  )

/** The database inside the cloud backup's user part, decrypted. */
async function uploadedCloudDatabase(): Promise<Buffer> {
  const userParts = [...s3.objects.entries()].filter(
    ([key]) =>
      key.startsWith(`/${BUCKET}/backups/`) && key.endsWith('user.chb'),
  )
  expect(userParts).toHaveLength(1)
  const [, sealed] = userParts[0]
  return buffer(
    Readable.from([sealed])
      .pipe(createDecryptStream(accountKey(), 1))
      .pipe(createGunzip()),
  )
}

test.beforeAll(async () => {
  await s3.start()
  await google.start()
  await drive.start()
  google.account = ACCOUNT
  await service.start(s3.endpoint, {
    ...google.serviceEnv,
    BACKUP_SECRET: 'e2e-backup-secret',
    BACKUP_KEY_SECRET: KEY_SECRET,
    BACKUP_S3_ENDPOINT: s3.endpoint,
    BACKUP_S3_BUCKET: BUCKET,
    BACKUP_S3_REGION: 'us-east-1',
    BACKUP_S3_ACCESS_KEY_ID: 'e2e-backup-access-key',
    BACKUP_S3_SECRET_ACCESS_KEY: 'e2e-backup-secret-key',
  })
  const env = {
    CHURCH_HUB_BACKEND_URL: service.url,
    DRIVE_API_ORIGIN: drive.url,
  }
  // Every secret the app keeps, seeded as a known value, then sealed.
  await server.start(env)
  await server.stop()
  toPlainTextShape(server.databasePath)
  await server.start(env)
  api = await server.adminRequest()
})

test.afterAll(async () => {
  await api?.dispose()
  await server.dispose()
  await service.dispose()
  await drive.stop()
  await google.stop()
  await s3.stop()
})

test('no backup holds a saved sign-in, key or password; this computer still holds them, sealed', async () => {
  await test.step('a Church Hub Cloud backup', async () => {
    const started = await api.post('/api/backup/cloud/sign-in', { data: {} })
    expect(started.status()).toBe(200)
    await followSignIn((await started.json()).data.authUrl)

    const backup = await api.post('/api/backup/cloud/backups', {
      data: {},
      ...SLOW,
    })
    expect(backup.status()).toBe(200)

    const uploaded = await uploadedCloudDatabase()
    expect(uploaded.subarray(0, 15).toString()).toBe('SQLite format 3')
    expect(secretsIn(uploaded)).toEqual([])
    // The bucket's other objects (manifest, resource blobs) hold none either.
    for (const [key, body] of s3.objects) {
      expect({ key, found: secretsIn(body) }).toEqual({ key, found: [] })
    }
  })

  await test.step('a Google Drive backup', async () => {
    const backup = await api.post('/api/backup/now', SLOW)
    expect(backup.status()).toBe(200)
    expect(drive.uploads).toHaveLength(1)
    const [uploaded] = drive.uploads
    expect(uploaded.includes(Buffer.from('SQLite format 3'))).toBe(true)
    expect(secretsIn(uploaded)).toEqual([])
  })

  await test.step('the database on this computer, sealed', async () => {
    const admin = withDatabase(
      server.databasePath,
      (db) =>
        db
          .prepare(
            'SELECT token, token_hash AS hash FROM users WHERE is_super_admin = 1',
          )
          .get() as { token: string; hash: string },
    )
    expect(
      openSealed(server.databasePath, admin.token, `users.token:${admin.hash}`),
    ).toBe(SECRETS.adminToken)
  })
})

test('restoring a cloud backup keeps this computer signed in and lists what to set up again', async () => {
  const listed = await (await api.get('/api/backup/cloud/backups')).json()
  const backupId = listed.data.backups[0].id as string
  const confirm = await api.post('/api/backup/cloud/confirmations', {
    data: { action: 'restore', backupId },
  })
  const restored = await api.post(
    `/api/backup/cloud/backups/${backupId}/restore`,
    {
      data: { confirmToken: (await confirm.json()).data.token },
      ...SLOW,
    },
  )
  expect(restored.status()).toBe(200)

  // Still signed in: the users kept their tokens.
  const status = await api.get('/api/secret-store')
  expect(status.status()).toBe(200)
  const { resetFeatures } = (await status.json()).data as {
    resetFeatures: string[]
  }
  expect(resetFeatures).toEqual(
    expect.arrayContaining([
      'ai-search',
      'cloud-sync',
      'google-drive',
      'live-translation',
      'listener-link',
      'livestream-hls',
      'obs',
      'stream-source',
      'remote-access',
      'song-sources',
      'webhooks',
      'youtube',
    ]),
  )
  // The sign-ins the restore kept are not asked for again.
  expect(resetFeatures).not.toContain('users')
  expect(resetFeatures).not.toContain('cloud-backup')
  const account = await (await api.get('/api/backup/cloud/status')).json()
  expect(JSON.stringify(account)).toContain(ACCOUNT.email)

  withDatabase(server.databasePath, (db) => {
    const count = (table: string) =>
      (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number })
        .n
    expect(count('youtube_auth')).toBe(0)
    expect(count('google_drive_auth')).toBe(0)
    expect(count('cloud_sync')).toBe(0)
    expect(
      db.prepare('SELECT password FROM obs_config').get() as {
        password: string
      },
    ).toEqual({ password: '' })
    // HLS & S3 came back without its key, so off.
    expect(
      db
        .prepare(
          'SELECT secret_access_key AS secret, is_enabled AS enabled FROM livestream_hls_storage',
        )
        .get(),
    ).toEqual({ secret: '', enabled: 0 })
  })
})
