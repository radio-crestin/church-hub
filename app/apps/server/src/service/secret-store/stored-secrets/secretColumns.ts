import { renewSystemToken, renewUserToken } from './renewToken'
import { stripSystemToken, stripUserToken } from './stripTokens'
import type { Database } from 'bun:sqlite'

/** What the user has to set up again after a restore from another computer. */
export type SecretFeature =
  | 'youtube'
  | 'google-drive'
  | 'cloud-sync'
  | 'listener-link'
  | 'remote-access'
  | 'cloud-backup'
  | 'obs'
  | 'song-sources'
  | 'ai-search'
  | 'live-translation'
  | 'users'
  | 'livestream-hls'
  | 'webhooks'
  | 'stream-source'

/**
 * A column holding a secret. Every value in it is sealed (secretPlaces has
 * its place: table, column and, with `rowKey`, that column's value).
 */
export interface SecretColumn {
  table: string
  column: string
  rowKey?: string
  /** Who must set it up again; null when the server renews it itself. */
  feature: (rowKey: string | undefined) => SecretFeature | null
  /** Puts the row back to "not set up" (or renews the secret). */
  forget: (db: Database, rowid: number, rowKey: string | undefined) => void
  /**
   * Takes the secret out of a copy that leaves this computer, when forget
   * would put a new one in its place (stripTokens). Default: forget.
   */
  strip?: SecretColumn['forget']
}

const SERVER_SECRET_FEATURES: Record<string, SecretFeature> = {
  live_translation_host_key: 'listener-link',
  remote_access_host_key: 'remote-access',
  // Devices remember this certificate: with another, they pair again.
  direct_link_identity: 'remote-access',
  cloud_backup_credential: 'cloud-backup',
  // OBS → Church Hub: a new ingest key is made on next use, and OBS's own
  // stream settings, kept to give back, are gone.
  livestream_ingest_key: 'stream-source',
  livestream_obs_previous_service: 'stream-source',
  livestream_ingest_past_keys: 'stream-source',
  // chat_keys (service/chat-keys) has none: a new generation is made on
  // next use, and paired devices give the old ones back when they connect.
}

const deleteRow = (table: string) => (db: Database, rowid: number) =>
  db.run(`DELETE FROM ${table} WHERE rowid = ?`, [rowid])

const blank =
  (table: string, column: string) => (db: Database, rowid: number) =>
    db.run(`UPDATE ${table} SET ${column} = '' WHERE rowid = ?`, [rowid])

/** A host key is made anew on first use; a new listener link is announced. */
function forgetServerSecret(db: Database, rowid: number, key = '') {
  deleteRow('server_secrets')(db, rowid)
  if (key !== 'live_translation_host_key') return
  db.run(
    `INSERT INTO app_settings (key, value) VALUES ('live_translation_link_changed', 'true')
     ON CONFLICT(key) DO UPDATE SET value = 'true', updated_at = unixepoch()`,
  )
}

/** HLS & S3 without its key: off until the key is entered again. */
function forgetHlsKey(db: Database, rowid: number) {
  db.run(
    "UPDATE livestream_hls_storage SET secret_access_key = '', is_enabled = 0 WHERE rowid = ?",
    [rowid],
  )
}

/**
 * A webhook keeps its name and events, and is turned off: once its URL and
 * secret are entered again, the user turns it back on, as the restore
 * notice says (unsigned meanwhile, its receiver would reject or trust it).
 */
function forgetWebhook(db: Database, rowid: number) {
  db.run(
    "UPDATE webhooks SET url = '', secret = '', is_enabled = 0 WHERE rowid = ?",
    [rowid],
  )
}

/** As disconnectCloudSync: the church's owner recovers it on this computer. */
function forgetCloudChurch(db: Database) {
  db.run('DELETE FROM cloud_sync')
  db.run('DELETE FROM sync_versions')
  db.run('DELETE FROM sync_edit_bases')
  db.run(
    "UPDATE sync_config SET transport = 'drive', sync_enabled = 0, last_error = NULL",
  )
}

/** Every column holding a secret: the one list (settings fields: secretSettingFields). */
export const SECRET_COLUMNS: readonly SecretColumn[] = [
  {
    table: 'server_secrets',
    column: 'value',
    rowKey: 'key',
    feature: (key = '') => SERVER_SECRET_FEATURES[key] ?? null,
    forget: forgetServerSecret,
  },
  ...['access_token', 'refresh_token'].map((column) => ({
    table: 'youtube_auth',
    column,
    feature: () => 'youtube' as const,
    forget: deleteRow('youtube_auth'),
  })),
  ...['access_token', 'refresh_token'].map((column) => ({
    table: 'google_drive_auth',
    column,
    feature: () => 'google-drive' as const,
    forget: deleteRow('google_drive_auth'),
  })),
  ...['server_token', 'read_url'].map((column) => ({
    table: 'cloud_sync',
    column,
    feature: () => 'cloud-sync' as const,
    forget: forgetCloudChurch,
  })),
  {
    table: 'obs_config',
    column: 'password',
    feature: () => 'obs',
    forget: blank('obs_config', 'password'),
  },
  {
    table: 'song_source_storage',
    column: 'secret_access_key',
    feature: () => 'song-sources',
    forget: blank('song_source_storage', 'secret_access_key'),
  },
  ...['url', 'secret'].map((column) => ({
    table: 'webhooks',
    column,
    rowKey: 'id',
    feature: () => 'webhooks' as const,
    forget: forgetWebhook,
  })),
  {
    table: 'livestream_hls_storage',
    column: 'secret_access_key',
    feature: () => 'livestream-hls',
    // Off too (forgotten here or stripped from a copy): a stream never
    // tries to upload with no key.
    forget: forgetHlsKey,
  },
  {
    table: 'users',
    column: 'token',
    rowKey: 'token_hash',
    feature: () => 'users',
    forget: renewUserToken,
    strip: stripUserToken,
  },
  {
    table: 'app_sessions',
    column: 'session_token',
    rowKey: 'name',
    feature: () => null,
    forget: (db, rowid, name = '') => renewSystemToken(db, rowid, name),
    strip: stripSystemToken,
  },
]

/** Settings fields' features, by settings key. */
export const SETTING_FEATURES: Record<string, SecretFeature> = {
  songs_ai_search_config: 'ai-search',
  bible_ai_search_config: 'ai-search',
  ai_search_config: 'ai-search',
  live_translation_settings: 'live-translation',
}
