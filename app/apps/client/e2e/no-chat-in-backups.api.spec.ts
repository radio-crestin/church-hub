import { hkdfSync } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { createGunzip } from 'node:zlib'
import {
  type APIRequestContext,
  type APIResponse,
  expect,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { FakeDrive } from './helpers/fake-drive'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { followSignIn } from './helpers/follow-sign-in'
import { withDatabase } from './helpers/plain-secrets'
import {
  addLinkSource,
  openSongXml,
  publishSongFolder,
} from './helpers/song-folder-source'
import { SyncService } from './helpers/sync-service'
import { makeTempDir, removeTempDir } from './helpers/temp-dir'
import { createDecryptStream } from '../../server/src/service/backup/cloud/cipher/createDecryptStream'

/**
 * The chat and the proposals stay on this computer: a local backup, an
 * export to a file, a Google Drive backup and a Church Hub Cloud backup hold
 * none of their rows, nor their text in a freed page. Each chat table and
 * the proposals are seeded with a known canary; the specs read exactly what
 * was written or uploaded. Restoring a backup works, and the chat comes back
 * empty, with its first room, also while the song sources are being checked
 * (their worker has its own connection to the database the restore replaces).
 */

test.describe.configure({ mode: 'serial', timeout: 600_000 })

const BUCKET = 'church-hub-backups'
const KEY_SECRET = 'e2e-backup-key-secret'
const ACCOUNT = { sub: 'google-no-chat', email: 'no.chat@example.com' }
const SLOW = { timeout: 300_000 }

/** One canary per table: what no backup may hold. */
const CANARY = {
  room: 'E2E-CANARY-chat-room-name',
  message: 'E2E-CANARY-chat-message-text',
  sender: 'E2E-CANARY-chat-sender-name',
  link: 'E2E-CANARY-chat-link-token-hash',
  proposal: 'E2E-CANARY-proposal-note',
}
const CHAT_TABLES = ['chat_rooms', 'chat_messages', 'chat_links', 'proposals']

const s3 = new FakeS3()
const google = new FakeGoogle()
const drive = new FakeDrive()
const service = new SyncService()
const server = new ExtraServer()
const folder = makeTempDir('church-hub-no-chat-')
let api: APIRequestContext

function seedChat(databasePath: string) {
  withDatabase(databasePath, (db) => {
    const now = Date.now()
    const room = db
      .prepare('INSERT INTO chat_rooms (name, created_at) VALUES (?, ?)')
      .run(CANARY.room, now).lastInsertRowid
    db.prepare(
      'INSERT INTO chat_messages (sender_id, sender_name, text, created_at, room_id) VALUES (1, ?, ?, ?, ?)',
    ).run(CANARY.sender, CANARY.message, now, room)
    db.prepare(
      'INSERT INTO chat_links (id, room_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
    ).run('e2e-link', room, CANARY.link, now, now + 86_400_000)
    db.prepare(
      `INSERT INTO proposals (id, target, title, note, user_id, user_name, state, created_at)
       VALUES ('e2e-proposal', '{}', 'E2E proposal', ?, 1, 'E2E', 'waiting', ?)`,
    ).run(CANARY.proposal, now)
    // A Drive sign-in, so a Drive backup can run (sealed at start).
    db.prepare(
      "INSERT INTO google_drive_auth (access_token, refresh_token, expires_at, email) VALUES ('ya29.e2e-no-chat', '1//e2e-no-chat', ?, 'e2e@example.com')",
    ).run(Math.floor(now / 1000) + 86_400)
  })
}

/** Which canaries the bytes still hold. */
function chatIn(bytes: Buffer): string[] {
  return Object.entries(CANARY)
    .filter(([, canary]) => bytes.includes(Buffer.from(canary)))
    .map(([name]) => name)
}

/** The rows each chat table holds in the database file `bytes`. */
function chatRows(bytes: Buffer): Record<string, number> {
  const path = join(folder, `inspect-${Date.now()}.db`)
  writeFileSync(path, bytes)
  return withDatabase(path, (db) =>
    Object.fromEntries(
      CHAT_TABLES.map((table) => [
        table,
        (
          db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as {
            n: number
          }
        ).n,
      ]),
    ),
  )
}

const NO_ROWS = Object.fromEntries(CHAT_TABLES.map((table) => [table, 0]))

/** A backup holds no chat: no row, no canary anywhere in its bytes. */
function expectNoChat(database: Buffer) {
  expect(database.subarray(0, 15).toString()).toBe('SQLite format 3')
  expect(chatIn(database)).toEqual([])
  expect(chatRows(database)).toEqual(NO_ROWS)
}

/** The account key, derived the way the backup service does. */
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
  return buffer(
    Readable.from([userParts[0][1]])
      .pipe(createDecryptStream(accountKey(), 1))
      .pipe(createGunzip()),
  )
}

/** The chat as the app shows it: its rooms, the first room's messages, the proposals. */
async function chatShown() {
  const rooms = (await (await api.get('/api/chat/rooms')).json()).data as {
    id: number
    name: string
  }[]
  const messages = (
    await (await api.get(`/api/chat/rooms/${rooms[0].id}/messages`)).json()
  ).data as unknown[]
  const proposals = (await (await api.get('/api/proposals')).json())
    .data as unknown[]
  return {
    rooms: rooms.map((room) => room.name),
    messages: messages.length,
    proposals: proposals.length,
  }
}

/** Fails with what the server answered and logged, not only its status. */
async function expectOk(response: APIResponse) {
  if (response.status() === 200) return
  const answer = await response.text()
  expect(
    response.status(),
    `${response.url()} answered ${answer}\nServer log:\n${server.log.slice(-4000)}`,
  ).toBe(200)
}

const EMPTY_CHAT = { rooms: ['General'], messages: 0, proposals: 0 }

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
    // The song sources are checked only when a test asks (no network).
    CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
    CHURCH_HUB_ALLOW_LOOPBACK_LINKS: 'true',
  }
  await server.start(env)
  await server.stop()
  seedChat(server.databasePath)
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
  removeTempDir(folder)
})

test('no backup holds the chat or the proposals; this computer still does', async () => {
  await test.step('a local backup', async () => {
    const configured = await api.put('/api/backup/config', {
      data: { localBackupPath: folder },
    })
    await expectOk(configured)
    const created = await api.post('/api/backup/local/now', SLOW)
    await expectOk(created)
    expectNoChat(readFileSync((await created.json()).data.path))
  })

  await test.step('an export to a file', async () => {
    const destinationPath = join(folder, 'export.db')
    const exported = await api.post('/api/database/export', {
      data: { destinationPath },
      ...SLOW,
    })
    await expectOk(exported)
    expectNoChat(readFileSync(destinationPath))
  })

  await test.step('a Google Drive backup', async () => {
    const backup = await api.post('/api/backup/now', SLOW)
    await expectOk(backup)
    expect(drive.uploads).toHaveLength(1)
    const [uploaded] = drive.uploads
    expect(chatIn(uploaded)).toEqual([])
    const start = uploaded.indexOf('SQLite format 3')
    expect(start).toBeGreaterThanOrEqual(0)
    expect(chatRows(uploaded.subarray(start))).toEqual(NO_ROWS)
  })

  await test.step('a Church Hub Cloud backup', async () => {
    const started = await api.post('/api/backup/cloud/sign-in', { data: {} })
    await expectOk(started)
    await followSignIn((await started.json()).data.authUrl)
    const backup = await api.post('/api/backup/cloud/backups', {
      data: {},
      ...SLOW,
    })
    await expectOk(backup)
    expectNoChat(await uploadedCloudDatabase())
    // The plaintext resource blobs and the manifest hold none either.
    for (const [key, body] of s3.objects) {
      expect({ key, found: chatIn(body) }).toEqual({ key, found: [] })
    }
  })

  await test.step('the chat on this computer is untouched', async () => {
    const live = withDatabase(server.databasePath, (db) =>
      CHAT_TABLES.filter(
        (table) =>
          (
            db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as {
              n: number
            }
          ).n > 0,
      ),
    )
    expect(live).toEqual(CHAT_TABLES)
  })
})

test('restoring a cloud or a local backup works, with an empty chat', async () => {
  // The cloud one first: the local backup predates the cloud sign-in.
  await test.step('a Church Hub Cloud backup', async () => {
    const listed = await (await api.get('/api/backup/cloud/backups')).json()
    const backupId = listed.data.backups[0].id as string
    const confirm = await api.post('/api/backup/cloud/confirmations', {
      data: { action: 'restore', backupId },
    })
    const restored = await api.post(
      `/api/backup/cloud/backups/${backupId}/restore`,
      { data: { confirmToken: (await confirm.json()).data.token }, ...SLOW },
    )
    await expectOk(restored)
    expect(await chatShown()).toEqual(EMPTY_CHAT)
  })

  await test.step('a local backup', async () => {
    const [backup] = readdirSync(folder).filter((name) =>
      name.startsWith('church-hub-backup-'),
    )
    const restored = await api.post('/api/backup/local/restore', {
      data: { fileName: backup },
      ...SLOW,
    })
    await expectOk(restored)
    expect((await restored.json()).data.success).toBe(true)
    expect(await chatShown()).toEqual(EMPTY_CHAT)
  })
})

test('a restore stops a running song check, which runs again after it', async () => {
  const sourceFolder = '/restore-during-check'
  const manifest = publishSongFolder(
    s3,
    sourceFolder,
    'E2E restore during a check',
    [
      {
        id: 'a',
        title: 'Restore check',
        xml: openSongXml('Restore check', ['x']),
      },
    ],
    'one',
  )
  const sourceId = await addLinkSource(api, manifest)
  // The backup restored below knows the source, so the check can run again.
  const backup = await api.post('/api/backup/local/now', SLOW)
  await expectOk(backup)
  const manifestReads = () =>
    s3.reads.filter((read) => read.path === `${sourceFolder}/manifest.json`)
      .length
  const running = async () =>
    (await (await api.get('/api/song-sources/updates')).json()).data
      .running as boolean
  let readsBeforeRestore = 0

  await test.step('a check holds the database, waiting for its songs', async () => {
    s3.holdBack = new RegExp(`^${sourceFolder}/songs/`)
    const before = manifestReads()
    const run = await api.post('/api/song-sources/updates/run', {
      data: { sourceIds: [sourceId] },
    })
    expect(run.status()).toBe(202)
    await expect
      .poll(manifestReads, { timeout: 60_000 })
      .toBeGreaterThan(before)
    expect(await running()).toBe(true)
    readsBeforeRestore = manifestReads()
  })

  await test.step('the restore stops it and replaces the database', async () => {
    const restored = await api.post('/api/backup/local/restore', {
      data: { fileName: (await backup.json()).data.fileName },
      ...SLOW,
    })
    await expectOk(restored)
    expect(await chatShown()).toEqual(EMPTY_CHAT)
  })

  await test.step('the check runs again on the restored database, and ends', async () => {
    await expect
      .poll(manifestReads, { timeout: 60_000 })
      .toBeGreaterThan(readsBeforeRestore)
    s3.release()
    await expect.poll(running, { timeout: 60_000 }).toBe(false)
  })
})
