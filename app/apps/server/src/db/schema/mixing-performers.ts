import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

/**
 * The performer book (Mixing › Settings › People and bands): who sings and
 * plays, the bands they are in and the songs a band plays, each with its
 * sound target. Local to this computer. Created by the add-mixing-performers
 * migration.
 */
export const mixingPerformers = sqliteTable('mixing_performers', {
  // A slug of the name: "ana-pop".
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // 'lead-vocal' | 'backing-vocal' | 'rapper' | 'choir' | 'speaker' | 'instrumentalist'
  role: text('role').notNull(),
  // The Church Hub user this performer is, when linked.
  userId: integer('user_id'),
  // VoiceProfile and MonitorPreferences, as JSON.
  voice: text('voice').notNull(),
  monitor: text('monitor').notNull(),
  notes: text('notes'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

/** A performer's channel as it was set for them: newest first, a few per performer. */
export const mixingPerformerSettings = sqliteTable(
  'mixing_performer_settings',
  {
    id: text('id').primaryKey(),
    performerId: text('performer_id').notNull(),
    channel: integer('channel').notNull(),
    roomId: text('room_id'),
    // Saved for one song of a band: the band and its band song.
    bandId: text('band_id'),
    bandSongId: text('band_song_id'),
    // Readable lines and the console's own scene lines, as JSON arrays.
    summary: text('summary').notNull(),
    lines: text('lines').notNull(),
    why: text('why'),
    savedAt: integer('saved_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('idx_mixing_performer_settings_performer').on(table.performerId),
  ],
)

export const mixingBands = sqliteTable('mixing_bands', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // SoundTarget, as JSON.
  target: text('target').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

export const mixingBandMembers = sqliteTable(
  'mixing_band_members',
  {
    bandId: text('band_id').notNull(),
    performerId: text('performer_id').notNull(),
  },
  (table) => [primaryKey({ columns: [table.bandId, table.performerId] })],
)

/**
 * A song a band plays: a Church Hub song (its title, key and tempo come from
 * the library) or a sound-only entry with its own name, key and tempo.
 */
export const mixingBandSongs = sqliteTable(
  'mixing_band_songs',
  {
    // Unique within its band: "song-12" for library song 12, a slug otherwise.
    id: text('id').notNull(),
    bandId: text('band_id').notNull(),
    songId: integer('song_id'),
    name: text('name'),
    songKey: text('song_key'),
    tempoBpm: integer('tempo_bpm'),
    target: text('target').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.bandId, table.id] }),
    uniqueIndex('idx_mixing_band_songs_song').on(table.bandId, table.songId),
  ],
)
