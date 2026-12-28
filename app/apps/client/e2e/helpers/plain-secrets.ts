import { createHash } from 'node:crypto'
import { copyFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

/**
 * Known secrets ("canaries") seeded in plain text into a stopped server's
 * database, as a version before secrets were sealed kept them; its next
 * start seals them. Specs then look for them where they must never be.
 */
export const SECRETS = {
  liveHostKey: 'e2e-live-host-key-plain-0123456789abcdefABCDEF',
  remoteHostKey: 'e2e-remote-host-key-plain-0123456789abcdefABCD',
  // OBS → Church Hub: the ingest key (the SRT passphrase), and OBS's own
  // YouTube stream key in the stream settings kept to give back to OBS.
  ingestKey: 'e2e-ingest-key-plain-ingest-key',
  obsOwnStreamKey: 'e2e-obs-own-stream-key-plain-0123',
  ingestPastKey: 'e2e-ingest-past-key-plain-past-key',
  aiKey: 'church-ai-key-not-from-the-repo',
  geminiKey: 'e2e-gemini-key-plain-0123456789',
  openaiKey: 'church-openai-key-not-from-the-repo',
  obsPassword: 'e2e-obs-password-plain-01234',
  youtubeAccess: 'ya29.e2e-youtube-access-plain-0123',
  youtubeRefresh: '1//e2e-youtube-refresh-plain-0123',
  driveAccess: 'ya29.e2e-drive-access-plain-0123',
  driveRefresh: '1//e2e-drive-refresh-plain-0123',
  cloudToken: 'chs_e2e-cloud-token-plain-0123456789',
  cloudReadPath: 'e2e-read-path-secret-plain-0123456789abcdef',
  s3Secret: 'e2e-s3-secret-access-key-plain-0123',
  hlsSecret: 'e2e-hls-secret-access-key-plain-0123',
  adminToken: 'usr_e2e-admin-token-plain-0123456789abcdef',
  systemToken: 'sys_e2e-system-token-plain-0123456789abcd',
  // A Slack-style webhook URL: its token is in the path.
  webhookUrl:
    'https://hooks.example.com/services/e2e-webhook-url-token-plain-0123456789',
  webhookSecret: 'e2e-webhook-signing-secret-plain-0123456789',
  deleted: 'e2e-deleted-secret-plain-0123456789',
}

/** The seeded webhook (off: it never sends), its URL and secret canaries. */
export const CANARY_WEBHOOK_ID = 'e2e-canary-webhook'

export const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex')

export function withDatabase<T>(path: string, use: (db: DatabaseSync) => T): T {
  // The server may be writing.
  const db = new DatabaseSync(path, { timeout: 5000 })
  try {
    return use(db)
  } finally {
    db.close()
  }
}

/** The database as a version that kept secrets in plain text left it. */
export function toPlainTextShape(databasePath: string) {
  withDatabase(databasePath, (db) => {
    const now = Math.floor(Date.now() / 1000)
    const setting = db.prepare(
      `INSERT INTO app_settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    )
    const serverSecret = db.prepare(
      'INSERT OR REPLACE INTO server_secrets (key, value) VALUES (?, ?)',
    )
    serverSecret.run('live_translation_host_key', SECRETS.liveHostKey)
    serverSecret.run('remote_access_host_key', SECRETS.remoteHostKey)
    serverSecret.run('livestream_ingest_key', SECRETS.ingestKey)
    serverSecret.run(
      'livestream_ingest_past_keys',
      JSON.stringify([SECRETS.ingestPastKey]),
    )
    serverSecret.run(
      'livestream_obs_previous_service',
      JSON.stringify({
        streamServiceType: 'rtmp_common',
        streamServiceSettings: {
          service: 'YouTube - RTMPS',
          server: 'rtmps://a.rtmps.youtube.com:443/live2',
          key: SECRETS.obsOwnStreamKey,
        },
      }),
    )
    // A secret deleted before the update: its bytes linger in a free page.
    serverSecret.run('deleted_secret', SECRETS.deleted)
    db.exec("DELETE FROM server_secrets WHERE key = 'deleted_secret'")
    setting.run(
      'songs_ai_search_config',
      JSON.stringify({
        enabled: true,
        provider: 'openai',
        model: 'gpt-5.2',
        apiKey: SECRETS.aiKey,
        baseUrl: '',
      }),
    )
    setting.run(
      'live_translation_settings',
      JSON.stringify({
        engine: 'gemini',
        sourceLanguage: 'ro',
        targets: [{ id: 't1', targetLanguage: 'en', voiceName: 'Kore' }],
        geminiApiKey: SECRETS.geminiKey,
        openaiApiKey: SECRETS.openaiKey,
      }),
    )
    db.exec('DELETE FROM obs_config')
    db.prepare(
      "INSERT INTO obs_config (host, port, password, auto_connect) VALUES ('127.0.0.1', 4455, ?, 0)",
    ).run(SECRETS.obsPassword)
    db.prepare(
      "INSERT INTO youtube_auth (access_token, refresh_token, expires_at, channel_name) VALUES (?, ?, ?, 'E2E channel')",
    ).run(SECRETS.youtubeAccess, SECRETS.youtubeRefresh, now + 86_400)
    db.prepare(
      "INSERT INTO google_drive_auth (access_token, refresh_token, expires_at, email) VALUES (?, ?, ?, 'e2e@example.com')",
    ).run(SECRETS.driveAccess, SECRETS.driveRefresh, now + 86_400)
    db.prepare(
      `INSERT INTO cloud_sync (id, service_url, church_id, read_url, device_id, server_token)
       VALUES (1, 'http://127.0.0.1:9', 'church-e2e', ?, 'device-e2e', ?)`,
    ).run(
      `http://127.0.0.1:9/churches/church-e2e-${SECRETS.cloudReadPath}`,
      SECRETS.cloudToken,
    )
    db.prepare(
      `INSERT INTO song_source_storage (id, endpoint, bucket, access_key_id, secret_access_key, public_base_url)
       VALUES (1, 'http://127.0.0.1:9', 'e2e-bucket', 'AKIAE2E', ?, 'http://127.0.0.1:9/e2e-bucket')`,
    ).run(SECRETS.s3Secret)
    db.prepare(
      `INSERT INTO livestream_hls_storage (id, is_enabled, endpoint, bucket, access_key_id, secret_access_key, public_base_url)
       VALUES (1, 1, 'http://127.0.0.1:9', 'e2e-hls', 'AKIAE2EHLS', ?, 'http://127.0.0.1:9/e2e-hls')`,
    ).run(SECRETS.hlsSecret)
    db.prepare(
      `INSERT OR REPLACE INTO webhooks (id, name, url, secret, events, is_enabled)
       VALUES ('${CANARY_WEBHOOK_ID}', 'E2E canary webhook', ?, ?, '["song.shown"]', 0)`,
    ).run(SECRETS.webhookUrl, SECRETS.webhookSecret)
    db.prepare(
      'UPDATE users SET token = ?, token_hash = ? WHERE is_super_admin = 1',
    ).run(SECRETS.adminToken, sha256(SECRETS.adminToken))
    db.prepare(
      'UPDATE app_sessions SET session_token = ?, session_token_hash = ?',
    ).run(SECRETS.systemToken, sha256(SECRETS.systemToken))
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  })
  // An older version's copy kept before its own upgrade.
  copyFileSync(
    databasePath,
    `${databasePath.replace(/app\.db$/, '')}app-v0.0.1.db`,
  )
}
