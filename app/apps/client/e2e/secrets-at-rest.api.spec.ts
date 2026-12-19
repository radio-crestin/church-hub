import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  type APIRequestContext,
  type APIResponse,
  expect,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import {
  CANARY_WEBHOOK_ID,
  SECRETS,
  sha256,
  toPlainTextShape,
  withDatabase,
} from './helpers/plain-secrets'
import { openSealed, SEALED } from './helpers/sealed-secrets'

/**
 * Saved secrets are sealed at rest (service/secret-store). An install
 * upgraded from a version that kept them in plain text has them sealed on
 * its first start, with no plain copy left anywhere in its database files,
 * and every feature keeps working. The settings API never returns them. A
 * backup restored on the same computer opens; one restored on another
 * computer can't, so its features ask to be set up again.
 */

test.describe.configure({ mode: 'serial', timeout: 600_000 })

const MASK = '••••••••'

const hostedRoomId = (hostKey: string) =>
  `h1${createHash('sha256').update(hostKey).digest('base64url')}`

let computerA: ExtraServer
let computerB: ExtraServer
let apiA: APIRequestContext
let apiB: APIRequestContext

/**
 * Every database file of a data folder that holds rows: app.db, its WAL, the
 * copies. Not the -shm file: it holds only the WAL's index, and the server's
 * SQLite locks bytes of it, which Windows refuses to read (EBUSY).
 */
const databaseFiles = (dataDir: string) =>
  readdirSync(dataDir)
    .filter((name) => /^app.*\.db/.test(name) && !name.endsWith('-shm'))
    .map((name) => join(dataDir, name))

function plainSecretsIn(dataDir: string): string[] {
  const found: string[] = []
  for (const path of databaseFiles(dataDir)) {
    const bytes = readFileSync(path)
    for (const [name, secret] of Object.entries(SECRETS)) {
      if (bytes.includes(Buffer.from(secret))) found.push(`${name} in ${path}`)
    }
  }
  return found
}

function storedValue(databasePath: string, query: string): string {
  return withDatabase(databasePath, (db) => {
    const row = db.prepare(query).get() as { value: string } | undefined
    if (!row) throw new Error(`no row for ${query}`)
    return row.value
  })
}

const openStored = (query: string, place: string) => {
  const stored = storedValue(computerA.databasePath, query)
  expect(stored, place).toMatch(SEALED)
  return openSealed(computerA.databasePath, stored, place)
}

const json = async (response: Promise<APIResponse>) => (await response).json()

test.beforeAll(async () => {
  computerA = new ExtraServer()
  await computerA.start()
  await computerA.stop()
  toPlainTextShape(computerA.databasePath)
  await computerA.start()
  await computerA.stop()
})

test.afterAll(async () => {
  await apiA?.dispose()
  await apiB?.dispose()
  await computerA?.dispose()
  await computerB?.dispose()
})

test('secrets are sealed at rest, still used, masked, and open only on the computer that sealed them', async ({}) => {
  await test.step('an upgrade seals every secret, features still use them, and the API masks them', async () => {
    await test.step('the first start seals every secret and leaves no plain copy', async () => {
      expect(plainSecretsIn(computerA.dataDir)).toEqual([])
      if (process.platform !== 'win32') {
        const mode = statSync(join(computerA.dataDir, 'secret-key.json')).mode
        expect(mode & 0o777).toBe(0o600)
      }

      expect(
        openStored(
          "SELECT value FROM server_secrets WHERE key = 'live_translation_host_key'",
          'server_secrets.value:live_translation_host_key',
        ),
      ).toBe(SECRETS.liveHostKey)
      expect(
        openStored(
          "SELECT value FROM server_secrets WHERE key = 'livestream_ingest_key'",
          'server_secrets.value:livestream_ingest_key',
        ),
      ).toBe(SECRETS.ingestKey)
      expect(
        openStored(
          "SELECT value FROM server_secrets WHERE key = 'livestream_obs_previous_service'",
          'server_secrets.value:livestream_obs_previous_service',
        ),
      ).toContain(SECRETS.obsOwnStreamKey)
      expect(
        openStored(
          "SELECT value FROM server_secrets WHERE key = 'livestream_ingest_past_keys'",
          'server_secrets.value:livestream_ingest_past_keys',
        ),
      ).toContain(SECRETS.ingestPastKey)
      expect(
        openStored(
          'SELECT refresh_token AS value FROM youtube_auth',
          'youtube_auth.refresh_token',
        ),
      ).toBe(SECRETS.youtubeRefresh)
      expect(
        openStored(
          'SELECT refresh_token AS value FROM google_drive_auth',
          'google_drive_auth.refresh_token',
        ),
      ).toBe(SECRETS.driveRefresh)
      expect(
        openStored(
          'SELECT server_token AS value FROM cloud_sync',
          'cloud_sync.server_token',
        ),
      ).toBe(SECRETS.cloudToken)
      expect(
        openStored(
          'SELECT read_url AS value FROM cloud_sync',
          'cloud_sync.read_url',
        ),
      ).toContain(SECRETS.cloudReadPath)
      expect(
        openStored(
          'SELECT secret_access_key AS value FROM song_source_storage',
          'song_source_storage.secret_access_key',
        ),
      ).toBe(SECRETS.s3Secret)
      expect(
        openStored(
          'SELECT secret_access_key AS value FROM livestream_hls_storage',
          'livestream_hls_storage.secret_access_key',
        ),
      ).toBe(SECRETS.hlsSecret)
      expect(
        openStored(
          'SELECT session_token AS value FROM app_sessions',
          'app_sessions.session_token:System API Token',
        ),
      ).toBe(SECRETS.systemToken)
      expect(
        openStored(
          'SELECT token AS value FROM users WHERE is_super_admin = 1',
          `users.token:${sha256(SECRETS.adminToken)}`,
        ),
      ).toBe(SECRETS.adminToken)

      expect(
        openStored(
          `SELECT url AS value FROM webhooks WHERE id = '${CANARY_WEBHOOK_ID}'`,
          `webhooks.url:${CANARY_WEBHOOK_ID}`,
        ),
      ).toBe(SECRETS.webhookUrl)
      expect(
        openStored(
          `SELECT secret AS value FROM webhooks WHERE id = '${CANARY_WEBHOOK_ID}'`,
          `webhooks.secret:${CANARY_WEBHOOK_ID}`,
        ),
      ).toBe(SECRETS.webhookSecret)

      // A value moved to another row no longer opens.
      const remote = storedValue(
        computerA.databasePath,
        "SELECT value FROM server_secrets WHERE key = 'remote_access_host_key'",
      )
      expect(() =>
        openSealed(
          computerA.databasePath,
          remote,
          'server_secrets.value:live_translation_host_key',
        ),
      ).toThrow()
    })
    await test.step('after the restart every feature still uses its secret', async () => {
      await computerA.start()
      apiA = await computerA.adminRequest()

      const listener = await json(
        apiA.get('/api/live-translation/stream-secret'),
      )
      expect(listener.secret).toBe(hostedRoomId(SECRETS.liveHostKey))
      const pairing = await json(apiA.get('/api/remote-access'))
      expect(pairing.data.secret).toBe(hostedRoomId(SECRETS.remoteHostKey))

      const obs = await json(apiA.get('/api/livestream/obs/config'))
      expect(obs.data.password).toBe(SECRETS.obsPassword)

      const youtube = await json(apiA.get('/api/livestream/youtube/status'))
      expect(youtube.data).toMatchObject({
        isAuthenticated: true,
        channelName: 'E2E channel',
      })

      const users = await json(apiA.get('/api/users'))
      const admin = (
        users.data as { isSuperAdmin: boolean; token: string }[]
      ).find((u) => u.isSuperAdmin)
      expect(admin?.token).toBe(SECRETS.adminToken)

      const storage = await json(apiA.get('/api/song-sources/storage'))
      expect(storage.data).toMatchObject({ hasSecret: true })
      expect(JSON.stringify(storage)).not.toContain(SECRETS.s3Secret)
      const hls = await json(apiA.get('/api/livestream/hls/config'))
      expect(hls.data).toMatchObject({ hasSecret: true, isEnabled: true })
      expect(JSON.stringify(hls)).not.toContain(SECRETS.hlsSecret)

      const webhooks = await apiA.get('/api/webhooks')
      const webhooksText = await webhooks.text()
      expect(webhooksText).not.toContain(SECRETS.webhookUrl)
      expect(webhooksText).not.toContain(SECRETS.webhookSecret)
      expect(
        JSON.parse(webhooksText).data.find(
          (w: { id: string }) => w.id === CANARY_WEBHOOK_ID,
        ),
      ).toMatchObject({
        maskedUrl: 'https://hooks.example.com/…',
        hasUrl: true,
        hasSecret: true,
      })

      // OBS → Church Hub: the key opens, only in the URLs to copy into OBS;
      // OBS's own stream settings, kept to give back, never leave the server.
      await apiA.put('/api/livestream/source/config', {
        data: { source: 'obs-relay' },
      })
      const source = await json(apiA.get('/api/livestream/source/config'))
      expect(source.data.ingest.local).toContain(
        `passphrase=${SECRETS.ingestKey}&`,
      )
      const obsSetup = await apiA.get('/api/livestream/source/obs')
      const obsSetupText = await obsSetup.text()
      expect(JSON.parse(obsSetupText).data).toMatchObject({ canRestore: true })
      expect(obsSetupText).not.toContain(SECRETS.obsOwnStreamKey)

      const status = await json(apiA.get('/api/secret-store'))
      expect(status.data).toEqual({
        keptIn: 'file',
        locked: false,
        resetFeatures: [],
      })
    })
    await test.step('the settings API masks saved keys; the mask keeps them, empty clears', async () => {
      const one = await json(
        apiA.get('/api/settings/app_settings/songs_ai_search_config'),
      )
      expect(JSON.parse(one.data.value).apiKey).toBe(MASK)
      const list = await (await apiA.get('/api/settings/app_settings')).text()
      const translation = await (
        await apiA.get('/api/live-translation/settings')
      ).text()
      for (const body of [list, translation]) {
        for (const secret of Object.values(SECRETS)) {
          expect(body).not.toContain(secret)
        }
      }
      expect(JSON.parse(translation)).toMatchObject({
        geminiApiKey: MASK,
        openaiApiKey: MASK,
      })

      const read = () =>
        JSON.parse(
          storedValue(
            computerA.databasePath,
            "SELECT value FROM app_settings WHERE key = 'songs_ai_search_config'",
          ),
        ) as { apiKey: string; model: string }
      const save = (config: Record<string, unknown>) =>
        apiA.post('/api/settings/app_settings', {
          data: {
            key: 'songs_ai_search_config',
            value: JSON.stringify(config),
          },
        })

      // The form sends the mask back with another change: the key stays.
      expect(
        (await save({ ...JSON.parse(one.data.value), model: 'gpt-e2e' })).ok(),
      ).toBe(true)
      expect(read().model).toBe('gpt-e2e')
      expect(read().apiKey).toMatch(SEALED)
      const aiStored = JSON.parse(
        storedValue(
          computerA.databasePath,
          "SELECT value FROM app_settings WHERE key = 'songs_ai_search_config'",
        ),
      ).apiKey as string
      expect(
        openSealed(
          computerA.databasePath,
          aiStored,
          'app_settings.value:songs_ai_search_config.apiKey',
        ),
      ).toBe(SECRETS.aiKey)

      // A new key is sealed; an empty one clears it.
      expect(
        (
          await save({
            ...read(),
            apiKey: 'church-new-ai-key-not-from-the-repo',
          })
        ).ok(),
      ).toBe(true)
      expect(plainSecretsIn(computerA.dataDir)).toEqual([])
      expect(
        openSealed(
          computerA.databasePath,
          read().apiKey,
          'app_settings.value:songs_ai_search_config.apiKey',
        ),
      ).toBe('church-new-ai-key-not-from-the-repo')
      expect((await save({ ...read(), apiKey: '' })).ok()).toBe(true)
      expect(read().apiKey).toBe('')

      // The live translation form keeps its keys the same way.
      const kept = await json(
        apiA.put('/api/live-translation/settings', {
          data: JSON.parse(translation),
        }),
      )
      expect(kept.settings).toMatchObject({
        geminiApiKey: MASK,
        openaiApiKey: MASK,
      })
      const liveSettings = JSON.parse(
        storedValue(
          computerA.databasePath,
          "SELECT value FROM app_settings WHERE key = 'live_translation_settings'",
        ),
      ) as { geminiApiKey: string }
      expect(
        openSealed(
          computerA.databasePath,
          liveSettings.geminiApiKey,
          'app_settings.value:live_translation_settings.geminiApiKey',
        ),
      ).toBe(SECRETS.geminiKey)
    })
  })
  await test.step('a restored backup opens its secrets on the same computer only, and a saved key never goes to a new address', async () => {
    await test.step('a backup restored on the same computer opens its secrets', async () => {
      const backup = join(computerA.dataDir, 'e2e-backup.db')
      const exported = await apiA.post('/api/database/export', {
        data: { destinationPath: backup },
      })
      expect(exported.ok()).toBe(true)
      expect(plainSecretsIn(computerA.dataDir)).toEqual([])

      await apiA.put('/api/livestream/obs/config', {
        data: { password: 'changed-after-the-backup' },
      })
      const restored = await apiA.post('/api/database/import', {
        data: { sourcePath: backup },
      })
      expect((await restored.json()).data.success).toBe(true)

      const obs = await json(apiA.get('/api/livestream/obs/config'))
      expect(obs.data.password).toBe(SECRETS.obsPassword)
      const listener = await json(
        apiA.get('/api/live-translation/stream-secret'),
      )
      expect(listener.secret).toBe(hostedRoomId(SECRETS.liveHostKey))
      const status = await json(apiA.get('/api/secret-store'))
      expect(status.data.resetFeatures).toEqual([])
    })
    await test.step('a backup restored on another computer asks to set its features up again', async () => {
      const backup = join(computerA.dataDir, 'e2e-backup-for-b.db')
      expect(
        (
          await apiA.post('/api/database/export', {
            data: { destinationPath: backup },
          })
        ).ok(),
      ).toBe(true)

      computerB = new ExtraServer(601)
      await computerB.start()
      apiB = await computerB.adminRequest()
      const restored = await apiB.post('/api/database/import', {
        data: { sourcePath: backup },
      })
      expect((await restored.json()).data.success).toBe(true)
      // The restored admin's token was renewed: sign in again.
      await apiB.dispose()
      apiB = await computerB.adminRequest()

      const status = await json(apiB.get('/api/secret-store'))
      expect(status.data.resetFeatures).toEqual([
        'cloud-sync',
        'google-drive',
        'listener-link',
        'live-translation',
        'livestream-hls',
        'obs',
        'remote-access',
        'song-sources',
        'stream-source',
        'users',
        'webhooks',
        'youtube',
      ])
      const webhook = (await json(apiB.get('/api/webhooks'))).data.find(
        (w: { id: string }) => w.id === CANARY_WEBHOOK_ID,
      )
      expect(webhook).toMatchObject({
        name: 'E2E canary webhook',
        events: ['song.shown'],
        maskedUrl: null,
        hasUrl: false,
        hasSecret: false,
        isEnabled: false,
      })

      const listener = await json(
        apiB.get('/api/live-translation/stream-secret'),
      )
      expect(listener.secret).toMatch(/^h1[A-Za-z0-9_-]{43}$/)
      expect(listener.secret).not.toBe(hostedRoomId(SECRETS.liveHostKey))
      expect(listener.linkChanged).toBe(true)
      const pairing = await json(apiB.get('/api/remote-access'))
      expect(pairing.data.secret).not.toBe(hostedRoomId(SECRETS.remoteHostKey))

      const obs = await json(apiB.get('/api/livestream/obs/config'))
      expect(obs.data.password).toBe('')
      // A new ingest key; OBS's own stream settings are gone, nothing to give back.
      const source = await json(apiB.get('/api/livestream/source/config'))
      expect(source.data.ingest.local).toMatch(/passphrase=[\w-]{20}&/)
      expect(source.data.ingest.local).not.toContain(SECRETS.ingestKey)
      const obsSetup = await json(apiB.get('/api/livestream/source/obs'))
      expect(obsSetup.data).toMatchObject({ canRestore: false })
      const youtube = await json(apiB.get('/api/livestream/youtube/status'))
      expect(youtube.data.isAuthenticated).toBe(false)
      const storage = await json(apiB.get('/api/song-sources/storage'))
      expect(storage.data).toMatchObject({
        bucket: 'e2e-bucket',
        hasSecret: false,
      })
      // No key, so off: no stream tries to upload with none.
      const hls = await json(apiB.get('/api/livestream/hls/config'))
      expect(hls.data).toMatchObject({
        bucket: 'e2e-hls',
        hasSecret: false,
        isEnabled: false,
      })
      const translation = await json(apiB.get('/api/live-translation/settings'))
      expect(translation).toMatchObject({ geminiApiKey: '', openaiApiKey: '' })

      const counts = withDatabase(computerB.databasePath, (db) =>
        ['youtube_auth', 'google_drive_auth', 'cloud_sync'].map(
          (table) =>
            (
              db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as {
                n: number
              }
            ).n,
        ),
      )
      expect(counts).toEqual([0, 0, 0])
      const users = await json(apiB.get('/api/users'))
      const admin = (
        users.data as { isSuperAdmin: boolean; token: string }[]
      ).find((u) => u.isSuperAdmin)
      expect(admin?.token).toMatch(/^usr_/)
      expect(admin?.token).not.toBe(SECRETS.adminToken)

      expect((await apiB.delete('/api/secret-store/reset-features')).ok()).toBe(
        true,
      )
      expect(
        (await json(apiB.get('/api/secret-store'))).data.resetFeatures,
      ).toEqual([])
    })
    await test.step('a saved key is never sent to a new address without entering it again', async () => {
      const aiConfig = (overrides: Record<string, unknown>) =>
        apiA.post('/api/settings/app_settings', {
          data: {
            key: 'bible_ai_search_config',
            value: JSON.stringify({
              enabled: true,
              provider: 'custom',
              model: 'e2e-model',
              baseUrl: 'https://ai.church.example/v1',
              apiKey: MASK,
              ...overrides,
            }),
          },
        })
      const storedAiKey = () =>
        openSealed(
          computerA.databasePath,
          JSON.parse(
            storedValue(
              computerA.databasePath,
              "SELECT value FROM app_settings WHERE key = 'bible_ai_search_config'",
            ),
          ).apiKey,
          'app_settings.value:bible_ai_search_config.apiKey',
        )

      expect((await aiConfig({ apiKey: SECRETS.aiKey })).ok()).toBe(true)
      // The mask with the same address keeps the key.
      expect((await aiConfig({ model: 'e2e-model-2' })).ok()).toBe(true)
      expect(storedAiKey()).toBe(SECRETS.aiKey)
      // The mask with a new base URL or provider is refused.
      for (const change of [
        { baseUrl: 'https://keys.attacker.example/v1' },
        { provider: 'openai' },
      ]) {
        const refused = await aiConfig(change)
        expect(refused.status()).toBe(400)
        expect((await refused.json()).error).toMatch(/re-enter the key/i)
        expect(storedAiKey()).toBe(SECRETS.aiKey)
      }
      // A key entered with the new address is taken.
      expect(
        (
          await aiConfig({
            baseUrl: 'https://ai2.church.example/v1',
            apiKey: 'church-ai-key-for-the-new-address',
          })
        ).ok(),
      ).toBe(true)
      expect(storedAiKey()).toBe('church-ai-key-for-the-new-address')

      // S3: a blank secret keeps the saved one only for the same endpoint.
      const storage = (await json(apiA.get('/api/song-sources/storage'))).data
      const putStorage = (input: Record<string, unknown>) =>
        apiA.put('/api/song-sources/storage', {
          data: { ...storage, ...input },
        })
      expect((await putStorage({ secretAccessKey: '' })).ok()).toBe(true)
      const movedBucket = await putStorage({
        endpoint: 'https://s3.attacker.example',
        secretAccessKey: '',
      })
      expect(movedBucket.status()).toBe(400)
      expect((await movedBucket.json()).error).toMatch(/re-enter the key/i)
      expect(
        (
          await putStorage({
            endpoint: 'https://s3.church.example',
            secretAccessKey: 'church-s3-secret-for-the-new-endpoint',
          })
        ).ok(),
      ).toBe(true)

      // OBS: a new host keeps no saved password.
      const obs = (await json(apiA.get('/api/livestream/obs/config'))).data
      const movedObs = await apiA.put('/api/livestream/obs/config', {
        data: { host: 'obs.attacker.example', port: obs.port },
      })
      expect(movedObs.status()).toBe(400)
      expect(
        (
          await apiA.put('/api/livestream/obs/config', {
            data: {
              host: 'obs.church.example',
              password: 'church-obs-password-2',
            },
          })
        ).ok(),
      ).toBe(true)
      expect(plainSecretsIn(computerA.dataDir)).toEqual([])
    })
  })
})
