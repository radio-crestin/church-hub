import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

import { users } from './auth'
import { songs } from './songs'

/**
 * A user's own chords for a song, next to its default ones in
 * `song_slides.chords`. Created by the add-chord-versions migration.
 */
export const chordVersions = sqliteTable(
  'chord_versions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    // Sync identity (service/sync/syncedTables.ts), set by the add-sync triggers.
    uuid: text('uuid').notNull().default(''),
    songId: integer('song_id')
      .notNull()
      .references(() => songs.id, { onDelete: 'cascade' }),
    ownerUserId: integer('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    // JSON `{ content, chords }[]`, one per song slide in order: slide ids
    // differ between a church's devices, their text and order don't.
    slides: text('slides').notNull().default('[]'),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index('idx_chord_versions_song').on(table.songId)],
)

/** The chord version a user last picked for a song; null is its default. */
export const userChordChoices = sqliteTable(
  'user_chord_choices',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    uuid: text('uuid').notNull().default(''),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    songId: integer('song_id')
      .notNull()
      .references(() => songs.id, { onDelete: 'cascade' }),
    chordVersionId: integer('chord_version_id').references(
      () => chordVersions.id,
      { onDelete: 'set null' },
    ),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    uniqueIndex('idx_user_chord_choices_user_song').on(
      table.userId,
      table.songId,
    ),
  ],
)
