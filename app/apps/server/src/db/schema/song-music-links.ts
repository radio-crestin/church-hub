import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

import { songs } from './songs'

/**
 * The song a music file plays, once a person said so (service/song-music).
 * The file is named by its path, as in synced playlists, so the link outlives
 * a folder that is scanned again. A song may have several files; a file has
 * one song at most.
 */
export const songMusicLinks = sqliteTable(
  'song_music_links',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    path: text('path').notNull(),
    songId: integer('song_id')
      .notNull()
      .references(() => songs.id, { onDelete: 'cascade' }),
    // `rejected`: a person said it isn't this song, so it's not suggested again.
    status: text('status', { enum: ['confirmed', 'rejected'] }).notNull(),
    // Set by ear: the second each slide starts at (JSON array) in the tune
    // played `repeats` times. NULL = found from the notes. `repeats` alone:
    // only how often the tune plays was chosen.
    verseTimes: text('verse_times'),
    repeats: integer('repeats'),
    // The timing found from the notes (JSON), kept while neither the file nor
    // the song's slides change.
    foundTiming: text('found_timing'),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    uniqueIndex('idx_song_music_links_path_song').on(table.path, table.songId),
    uniqueIndex('idx_song_music_links_confirmed')
      .on(table.path)
      .where(sql`status = 'confirmed'`),
    index('idx_song_music_links_song').on(table.songId),
  ],
)
