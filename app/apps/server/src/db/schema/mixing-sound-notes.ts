import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * Sound notes: what people and agents heard, wanted and changed, on a strip,
 * a song or a moment (Mixing › Changes). Local to this computer. Created by
 * the add-mixing-sound-notes migration.
 */
export const mixingSoundNotes = sqliteTable(
  'mixing_sound_notes',
  {
    id: text('id').primaryKey(),
    // 'heard' | 'wanted' | 'changed'
    kind: text('kind').notNull(),
    text: text('text').notNull(),
    why: text('why'),
    // The service or rehearsal: "Sunday service", "rehearsal 14 Oct".
    event: text('event'),
    // 'agent' | 'user'
    author: text('author').notNull(),
    agentName: text('agent_name'),
    // The moment it is about.
    at: integer('at', { mode: 'timestamp_ms' }).notNull(),
    // A strip's mixTargetKey: `channel:3`, `bus:1`, `main`.
    strip: text('strip'),
    songId: integer('song_id'),
    performerId: text('performer_id'),
    bandId: text('band_id'),
    // A band's sound-only song (one not in the library), with bandId.
    bandSongId: text('band_song_id'),
    roomId: text('room_id'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    editedAt: integer('edited_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    index('idx_mixing_sound_notes_at').on(table.at),
    index('idx_mixing_sound_notes_strip').on(table.strip),
    index('idx_mixing_sound_notes_song').on(table.songId),
  ],
)
