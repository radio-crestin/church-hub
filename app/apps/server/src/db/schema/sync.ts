import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

/**
 * Entity types the library sync carries (Drive and cloud). Each is an
 * aggregate: `song` includes its slides and tags, `schedule` its items and
 * nested verses, `music_playlist` its items, `role` and `user` their
 * permissions. A `setting` is identified by its key.
 */
export const SYNC_ENTITY_TYPES = [
  'song',
  'song_category',
  'song_group',
  'schedule',
  'song_tag',
  'song_bookmark',
  'song_bookmark_note',
  'bible_bookmark',
  'bible_bookmark_note',
  'music_playlist',
  'setting',
  'role',
  'user',
  'chord_version',
  'user_chord_choice',
] as const

export type SyncEntityType = (typeof SYNC_ENTITY_TYPES)[number]

/**
 * Single-row configuration for Google Drive library sync (independent from the
 * whole-database backup feature, though it shares the same Drive connection).
 */
export const syncConfig = sqliteTable('sync_config', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  syncEnabled: integer('sync_enabled', { mode: 'boolean' })
    .notNull()
    .default(false),
  /** How often to poll Drive for remote changes when idle. */
  pollIntervalMinutes: integer('poll_interval_minutes').notNull().default(5),
  lastSyncAt: integer('last_sync_at', { mode: 'timestamp' }),
  lastError: text('last_error'),
  /** Which transport syncs the library: the cloud sync service or Drive. */
  transport: text('transport', { enum: ['drive', 'cloud'] })
    .notNull()
    .default('drive'),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

/**
 * Single-row internal sync engine state (id = 1, created by migration).
 *
 * `applying` gates the change-tracking triggers: the engine sets it to 1 while
 * writing remote changes into the local DB so those writes are not re-recorded
 * as local edits (which would echo them back and forth between devices).
 */
export const syncState = sqliteTable('sync_state', {
  id: integer('id').primaryKey(),
  /** Random identifier of this installation, used to attribute file writes. */
  deviceId: text('device_id').notNull(),
  /** Human-readable machine name shown in the changes list (os.hostname). */
  deviceName: text('device_name').notNull().default(''),
  applying: integer('applying').notNull().default(0),
  /** Drive file id of the shared library file, once known. */
  remoteFileId: text('remote_file_id'),
  /** Drive-reported version of the library file at the last successful sync. */
  remoteFileVersion: text('remote_file_version'),
  /**
   * The user (uuid) the current request acts for, set just before each of
   * its statements (db/actingUser.ts): the triggers stamp it on the changes
   * they queue. Null: the server itself.
   */
  actingUser: text('acting_user'),
  /** Counts the changes queued so far: each one's number (syncPending.seq). */
  pendingSeq: integer('pending_seq').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

/**
 * Dirty set of aggregates changed locally since the last successful upload.
 * Populated by SQLite triggers on the synced tables; cleared by the engine
 * after the merged library file is uploaded to Drive.
 */
export const syncPending = sqliteTable(
  'sync_pending',
  {
    entityType: text('entity_type').notNull(),
    entityUuid: text('entity_uuid').notNull(),
    queuedAt: integer('queued_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    /** The user (uuid) who made the change; null: the server itself. */
    author: text('author'),
    /** The order it was queued in (syncState.pendingSeq). */
    seq: integer('seq').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.entityType, table.entityUuid] })],
)

/**
 * Local deletion markers. Hard deletes leave no row behind, so triggers record
 * one here; the merge carries them into the shared library file so other
 * devices delete their copy too. Pruned after `TOMBSTONE_RETENTION_DAYS`.
 */
export const syncTombstones = sqliteTable(
  'sync_tombstones',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    entityType: text('entity_type').notNull(),
    entityUuid: text('entity_uuid').notNull(),
    deletedAt: integer('deleted_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    /** The user (uuid) who deleted it; null: the server itself. */
    author: text('author'),
  },
  (table) => [
    uniqueIndex('idx_sync_tombstones_entity').on(
      table.entityType,
      table.entityUuid,
    ),
  ],
)

/**
 * Feed of changes applied from other devices, powering the "updated elsewhere"
 * badges in the songs and schedules lists. `conflict` marks rows where a local
 * unsynced edit was overwritten by a newer remote version (last-writer-wins);
 * `rejected` a local change the sync service refused (its author may not make
 * it), put back as the church has it.
 */
export const syncUpdates = sqliteTable(
  'sync_updates',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    entityType: text('entity_type').notNull(),
    entityUuid: text('entity_uuid').notNull(),
    /** Local row id after apply (null when the entity was removed). */
    localId: integer('local_id'),
    changeKind: text('change_kind', {
      enum: ['added', 'updated', 'removed', 'conflict', 'rejected'],
    }).notNull(),
    /** Display title snapshot, so removed entities can still be named. */
    title: text('title').notNull(),
    /** Name of the device the change was made on (null when unattributed). */
    sourceDevice: text('source_device'),
    /** For `rejected`: the permission its author lacked. */
    detail: text('detail'),
    occurredAt: integer('occurred_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    seen: integer('seen', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [
    index('idx_sync_updates_seen').on(table.seen),
    index('idx_sync_updates_entity').on(table.entityType, table.entityUuid),
  ],
)

/**
 * This server's church on the cloud sync service (T-171), single row id = 1.
 * `readUrl` is the public, unlisted bucket path the library is read from;
 * `serverToken` authenticates its writes. `seq` is the last segment applied
 * here, `headEtag` the head.json version it came from.
 */
export const cloudSync = sqliteTable('cloud_sync', {
  id: integer('id').primaryKey(),
  serviceUrl: text('service_url').notNull(),
  churchId: text('church_id').notNull(),
  readUrl: text('read_url').notNull(),
  deviceId: text('device_id').notNull(),
  serverToken: text('server_token').notNull(),
  seq: integer('seq').notNull().default(0),
  headEtag: text('head_etag'),
  /** What its user may read of the church, as head.json last named it (null: the PC, or not read yet). */
  readView: text('read_view'),
  /** The Google account owning the church (T-172); null for a guest church. */
  ownerEmail: text('owner_email'),
  /** The church's profile as its owner set it (null: not named yet). */
  churchName: text('church_name'),
  churchCity: text('church_city'),
  /** ISO 3166-1 alpha-2. */
  churchCountry: text('church_country'),
  /** Its public page's address: `<web app>/<slug>`. */
  churchSlug: text('church_slug'),
  /** The address the service gave it, named or not, for the links this PC makes (null: not heard yet). */
  churchAddress: text('church_address'),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

/**
 * The central version of every synced row (cloud transport): sent as the
 * base of the next change to it, so the service can refuse one made on an
 * older version. `deleted` marks a delete already published.
 */
export const syncVersions = sqliteTable(
  'sync_versions',
  {
    entityType: text('entity_type').notNull(),
    entityUuid: text('entity_uuid').notNull(),
    version: integer('version').notNull(),
    deleted: integer('deleted', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.entityType, table.entityUuid] })],
)

/**
 * How a song or program was before its first edit here not yet sent, as
 * the JSON of its library row: what both sides started from when another
 * device changed it too (service/sync/join-edits). Written by triggers
 * (add-joined-edits).
 */
export const syncEditBases = sqliteTable(
  'sync_edit_bases',
  {
    entityType: text('entity_type').notNull(),
    entityUuid: text('entity_uuid').notNull(),
    data: text('data').notNull(),
  },
  (table) => [primaryKey({ columns: [table.entityType, table.entityUuid] })],
)

/**
 * The versions kept with a song or program whose same part two devices
 * changed (join-edits' OtherVersion, a JSON list): synced with the row.
 */
export const syncOtherVersions = sqliteTable(
  'sync_other_versions',
  {
    entityType: text('entity_type').notNull(),
    entityUuid: text('entity_uuid').notNull(),
    versions: text('versions').notNull(),
  },
  (table) => [primaryKey({ columns: [table.entityType, table.entityUuid] })],
)

/**
 * What this version doesn't know of a row the church has (a newer version's
 * fields), as JSON: sent back with the row's next edit, so an older version
 * never removes them (service/sync/unknown-fields). Gone with the row
 * (triggers: add-unknown-fields).
 */
export const syncUnknownFields = sqliteTable(
  'sync_unknown_fields',
  {
    entityType: text('entity_type').notNull(),
    entityUuid: text('entity_uuid').notNull(),
    fields: text('fields').notNull(),
  },
  (table) => [primaryKey({ columns: [table.entityType, table.entityUuid] })],
)

/**
 * The fields the church's row leaves out, as a JSON list of names: an older
 * version of the app, which doesn't know them, edited it there.
 */
export const syncLeftOut = sqliteTable(
  'sync_left_out',
  {
    entityType: text('entity_type').notNull(),
    entityUuid: text('entity_uuid').notNull(),
    names: text('names').notNull(),
  },
  (table) => [primaryKey({ columns: [table.entityType, table.entityUuid] })],
)

/**
 * What the version that last read the whole church knew of it, by where it
 * read it (`cloud`, `drive`), as a JSON list of names (knownNames). One that
 * knows more reads the church again.
 */
export const syncKnownNames = sqliteTable('sync_known_names', {
  transport: text('transport', { enum: ['cloud', 'drive'] }).primaryKey(),
  names: text('names').notNull(),
})
