#!/usr/bin/env bun
/**
 * Cuts a copy of an installed Church Hub's data off from everything outside
 * it, before a test build first starts on it: the church's cloud and phones,
 * Google Drive, YouTube, webhooks, song publishing, OBS, the mixer, MIDI and
 * the keys held for every program. The copy keeps its songs, programs, Bible,
 * users, screens and templates.
 *
 * On the computer the copy came from, the copy can open the installed app's
 * sealed secrets (its data key is in that user's credential store), so they
 * are deleted, not left as unreadable. Then the script proves it: no sealed
 * value, and none of the identifiers it removed, is left anywhere in the
 * database or in the file's bytes.
 *
 * Usage: bun app/scripts/detach-data-copy.ts <data dir>
 *   <data dir> holds the copy's app.db (scripts/snapshot-db.ts) and has never
 *   been started; the installed app's own folder is refused.
 * Prints names and counts only, never a value. Exits 1 when anything is left.
 */

import { randomUUID } from 'node:crypto'
import {
  constants,
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, resolve } from 'node:path'

import { Database } from 'bun:sqlite'
import { withoutTriggers } from '../apps/server/src/service/backup/cloud/resources/withoutTriggers'
import { removeSecrets } from '../apps/server/src/service/backup/withoutSecrets'
import {
  parseSettingObject,
  SECRET_SETTINGS,
} from '../apps/server/src/service/secret-store/secretSettingFields'
import { isServerSecretKey } from '../apps/server/src/service/settings/isServerSecretKey'

/** Emptied: identities, destinations and what waits to be sent to them. */
const EMPTIED_TABLES = [
  'cloud_sync',
  'sync_pending',
  'sync_tombstones',
  'sync_versions',
  'google_drive_auth',
  'youtube_auth',
  'server_secrets',
  'webhooks',
  'webhook_deliveries',
  'livestream_hls_storage',
  'song_source_storage',
  'song_source_publications',
  'song_source_subscriptions',
  'song_source_song_cache',
  'song_library_shares',
  'chat_links',
  'chat_cloud_state',
  'chat_cloud_key_proofs',
  'sync_updates',
  // Past YouTube broadcasts: their ids and links.
  'broadcast_history',
  // The livestream's old mixer: left, a migration would make it Mixing's
  // console, connected at the first start.
  'mixer_config',
]

/** Switched off or blanked; a table or column an older version lacks is skipped. */
const BLANKED_COLUMNS: Record<
  string,
  Record<string, string | number | null>
> = {
  sync_config: { sync_enabled: 0, transport: 'drive', last_error: null },
  sync_state: {
    device_id: randomUUID(),
    device_name: 'Detached test copy',
    remote_file_id: null,
    remote_file_version: null,
  },
  backup_config: { auto_backup_enabled: 0, local_backup_path: null },
  youtube_config: {
    stream_key_id: null,
    playlist_id: null,
    selected_broadcast_id: null,
  },
  broadcast_templates: { stream_key_id: null, playlist_id: null },
  // The app dials OBS at every start, whatever auto_connect says: a port
  // nothing answers on (9, discard) keeps the live OBS out of reach.
  obs_config: { auto_connect: 0, password: '', host: '127.0.0.1', port: 9 },
  obs_scenes: { shortcuts: '[]' },
  scene_automation_state: { is_enabled: 0 },
  schedules: { start_on_app_start: 0 },
  screens: { open_on_startup: 0, always_on_top: 0, close_on_escape: 1 },
}

/** Settings that name an account, a device or a destination, or hold a key. */
const REMOVED_SETTINGS = [
  'public_access',
  'public_page_share_id',
  'screen_links',
  'trusted_origins',
  'cloud_backup_schedule',
  'live_translation_link_changed',
  'live_translation_settings',
  'songs_ai_search_config',
  'bible_ai_search_config',
  'ai_search_config',
  'livestream_source',
  'song_sources_updates',
  // The keys held for every program, and the MIDI controller.
  'global_keyboard_shortcuts',
  'mixing_console',
  'mixing_consoles',
  'mixing_hearing',
  'mixing_hostfx',
  'mixing_broadcast',
  'mixing_virtual_device',
  'mixing_audio_devices',
  'mixing_agent_permissions',
  'mixing_recordings_backup_audio',
]

/** On when missing, or turned on by a page then, so set to off. */
const SWITCHED_OFF_SETTINGS: Record<string, string> = {
  song_sources_auto_update: 'false',
  // Missing, opening Settings > Phones turns it on.
  remote_access_enabled: 'false',
  mixing_following: '{"following":false}',
  mixing_terminals: '{"otherDevices":false}',
  mixing_analysis: '{"allowed":false}',
}

/** Whose values must be nowhere in the copy afterwards. */
const IDENTIFIERS: Record<string, string[]> = {
  cloud_sync: ['church_id', 'device_id', 'server_token', 'read_url'],
  google_drive_auth: ['access_token', 'refresh_token'],
  youtube_auth: ['access_token', 'refresh_token', 'channel_id'],
  youtube_config: ['stream_key_id', 'playlist_id', 'selected_broadcast_id'],
  broadcast_history: ['broadcast_id'],
  broadcast_templates: ['stream_key_id', 'playlist_id'],
  server_secrets: ['value'],
  webhooks: ['url', 'secret'],
  livestream_hls_storage: ['endpoint', 'access_key_id', 'secret_access_key'],
  song_source_storage: ['endpoint', 'access_key_id', 'secret_access_key'],
  chat_links: ['token_hash'],
  chat_cloud_state: ['church_id'],
  sync_state: ['device_id', 'remote_file_id'],
  users: ['token', 'token_hash'],
  app_sessions: ['session_token', 'session_token_hash'],
  obs_config: ['password'],
}
/** A YouTube video's id. Shorter values turn up in ordinary text. */
const SHORTEST_IDENTIFIER = 11

/** What an app of any version leaves beside its database. */
const USED_BY_AN_APP =
  /^(secret-key\.json|installation-id|app-version\.json|logs|media|mixing|stream-engine\.pid|app-v.*\.db|app\.db[.-].+)$/

const SEALED = 'enc:v1:'
const quoted = (name: string) => `"${name.replace(/"/g, '""')}"`

function installedDataDir(): string {
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'church-hub')
  }
  if (process.platform === 'win32') {
    return join(
      process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'),
      'church-hub',
    )
  }
  return join(homedir(), '.config', 'church-hub')
}

const isInside = (child: string, parent: string) => {
  const path = relative(parent, child)
  return path === '' || (!path.startsWith('..') && resolve(path) !== path)
}

/** The copy's folder, or an error for one an app uses. */
function checkedDataDir(arg: string | undefined): string {
  if (!arg) {
    throw new Error('usage: bun app/scripts/detach-data-copy.ts <data dir>')
  }
  if (!existsSync(join(arg, 'app.db'))) throw new Error(`no app.db in ${arg}`)
  const dir = realpathSync(arg)
  const installed = installedDataDir()
  if (existsSync(installed) && isInside(dir, realpathSync(installed))) {
    throw new Error(`${dir} is the installed app's own data: copy it first`)
  }
  const { nlink, mode } = lstatSync(join(dir, 'app.db'))
  if (nlink > 1 || (mode & constants.S_IFMT) === constants.S_IFLNK) {
    throw new Error(
      `${dir}/app.db is a link to another database: copy it first`,
    )
  }
  // Whatever account runs this, a folder an app has run in is recognised by
  // what the app leaves there; its version backups hold the secrets too.
  const used = readdirSync(dir).filter((name) => USED_BY_AN_APP.test(name))
  if (used.length > 0) {
    throw new Error(
      `${dir} has ${used.join(', ')}: an app uses or used this folder. Give a fresh snapshot alone in its folder (scripts/snapshot-db.ts)`,
    )
  }
  return dir
}

const tablesOf = (db: Database) =>
  db
    .query<{ name: string }, []>(
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    )
    .all()
    .map(({ name }) => name)

const columnsOf = (db: Database, table: string) =>
  db
    .query<{ name: string }, [string]>('SELECT name FROM pragma_table_info(?)')
    .all(table)
    .map(({ name }) => name)

const settingsOf = (db: Database) =>
  db
    .query<{ key: string; value: string }, []>(
      'SELECT key, value FROM app_settings',
    )
    .all()

function collectIdentifiers(db: Database): Set<string> {
  const found = new Set<string>()
  for (const [table, columns] of Object.entries(IDENTIFIERS)) {
    const present = columnsOf(db, table)
    for (const column of columns.filter((name) => present.includes(name))) {
      const rows = db
        .query<{ value: unknown }, []>(
          `SELECT ${column} AS value FROM ${table}`,
        )
        .all()
      for (const { value } of rows) {
        if (typeof value === 'string' && value.length >= SHORTEST_IDENTIFIER) {
          found.add(value)
        }
      }
    }
  }
  for (const { key, value } of settingsOf(db)) {
    const fields = SECRET_SETTINGS[key]?.secrets ?? []
    const setting = fields.length > 0 ? parseSettingObject(value) : null
    for (const field of fields) {
      const secret = setting?.[field]
      if (typeof secret === 'string' && secret.length >= SHORTEST_IDENTIFIER) {
        found.add(secret)
      }
    }
  }
  // Older versions kept the server's secrets among the settings.
  for (const { key, value } of settingsOf(db)) {
    if (isServerSecretKey(key) && value.length >= SHORTEST_IDENTIFIER) {
      found.add(value)
    }
  }
  return found
}

/** Clears the copy and returns what it changed, by name. */
function detach(db: Database): string[] {
  const done: string[] = []
  const clear = (what: string, sql: string, ...values: unknown[]) => {
    const { changes } = db.query(sql).run(...(values as string[]))
    if (changes > 0) done.push(`${what}: ${changes}`)
  }
  const tables = tablesOf(db)
  withoutTriggers(db, tables, () => {
    for (const table of EMPTIED_TABLES.filter((t) => tables.includes(t))) {
      clear(`emptied ${table}`, `DELETE FROM ${table}`)
    }
    for (const [table, values] of Object.entries(BLANKED_COLUMNS)) {
      const present = columnsOf(db, table)
      const columns = Object.keys(values).filter((c) => present.includes(c))
      if (columns.length === 0) continue
      clear(
        `blanked ${table} (${columns.join(', ')})`,
        `UPDATE ${table} SET ${columns.map((c) => `${c} = ?`).join(', ')}`,
        ...columns.map((c) => values[c]),
      )
    }
    // Without a row the app makes one for the live OBS.
    if (tables.includes('obs_config')) {
      clear(
        'added an obs_config out of reach',
        `INSERT INTO obs_config (host, port, password, auto_connect)
         SELECT '127.0.0.1', 9, '', 0 WHERE NOT EXISTS (SELECT 1 FROM obs_config)`,
      )
    }
    // Pages set to open in a window of their own at start stay shut.
    clear(
      'sidebar pages no longer open at start',
      `UPDATE app_settings SET value = replace(replace(value, '"autoOpenOnStartup":true', '"autoOpenOnStartup":false'), '"autoOpenOnStartup": true', '"autoOpenOnStartup": false')
       WHERE key = 'sidebar_configuration' AND value LIKE '%"autoOpenOnStartup"%true%'`,
    )
    const serverSecrets = settingsOf(db)
      .map(({ key }) => key)
      .filter(isServerSecretKey)
    for (const key of [...REMOVED_SETTINGS, ...serverSecrets]) {
      clear(
        `removed setting ${key}`,
        'DELETE FROM app_settings WHERE key = ?',
        key,
      )
    }
    for (const [key, value] of Object.entries(SWITCHED_OFF_SETTINGS)) {
      clear(
        `switched off ${key}`,
        `INSERT INTO app_settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        key,
        value,
      )
    }
  })
  return done
}

/** Every text column still holding a sealed value or a removed identifier. */
function findLeftovers(db: Database, identifiers: Set<string>): string[] {
  const left: string[] = []
  for (const table of tablesOf(db)) {
    for (const column of columnsOf(db, table)) {
      const rows = db
        .query<{ value: string }, []>(
          `SELECT CAST(${quoted(column)} AS TEXT) AS value FROM ${quoted(table)}
           WHERE typeof(${quoted(column)}) IN ('text', 'blob')`,
        )
        .iterate()
      let count = 0
      for (const { value } of rows) {
        if (!value) continue
        if (value.includes(SEALED)) count += 1
        else if (identifiers.has(value)) count += 1
        else if (table === 'app_settings' && column === 'value') {
          if ([...identifiers].some((id) => value.includes(id))) count += 1
        }
      }
      if (count > 0) left.push(`${table}.${column}: ${count}`)
    }
  }
  return left
}

/** The same in the file's bytes, free pages included; says how many, never which. */
function countInFile(file: string, identifiers: Set<string>): number {
  const bytes = readFileSync(file)
  return [SEALED, ...identifiers].filter((id) => bytes.includes(id)).length
}

/** The files beside the database that say what the app may do on its own. */
function writeAppFiles(dir: string): void {
  // This computer only: no port on the church's network, no firewall question.
  writeFileSync(join(dir, 'lan-access.json'), '{"on":false}\n')
  writeFileSync(
    join(dir, 'analytics.json'),
    `${JSON.stringify({ enabled: false, installId: randomUUID(), computerAnswer: 'declined' }, null, 2)}\n`,
  )
  // A stream's FFmpeg process id, which the next start would stop.
  rmSync(join(dir, 'stream-engine.pid'), { force: true })
}

const say = (line: string) => {
  // biome-ignore lint/suspicious/noConsole: the script's result
  console.log(line)
}

const dir = checkedDataDir(process.argv[2])
const file = join(dir, 'app.db')
const db = new Database(file)
db.run('PRAGMA journal_mode = DELETE')
const identifiers = collectIdentifiers(db)
// The app's own list of secrets first, so one added to it later is covered.
removeSecrets(db)
const done = detach(db)
db.run('VACUUM')
// For a person to read: a setting no list above knows shows up here.
const kept = settingsOf(db)
  .map(({ key }) => key)
  .filter((key) => !/_v\d+(_\w+)?$/.test(key))
const leftovers = findLeftovers(db, identifiers)
const { integrity_check: integrity } = db
  .query('PRAGMA integrity_check')
  .get() as { integrity_check: string }
db.close()
const inFile = countInFile(file, identifiers)
writeAppFiles(dir)

for (const line of done) say(line)
say(`Settings kept: ${kept.join(', ')}`)
say(`${identifiers.size} identifiers checked; integrity ${integrity}`)
if (leftovers.length > 0 || inFile > 0 || integrity !== 'ok') {
  for (const line of leftovers) say(`LEFT in ${line}`)
  if (inFile > 0) say(`LEFT in the file's bytes: ${inFile}`)
  say('NOT detached: do not start an app on this copy')
  process.exit(1)
}
say(`Detached: ${dir}`)
