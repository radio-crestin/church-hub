import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'

/**
 * Multitrack recordings (Mixing › Recordings): one row per recording, its
 * tracks and routing as JSON; the audio is one WAV per track under
 * `<data>/mixing/recordings/<id>/`. Created by the add-mixing-recordings
 * migration, with the tables below.
 */
export const mixingRecordings = sqliteTable(
  'mixing_recordings',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    // 'recording' | 'importing' | 'done' | 'interrupted'
    status: text('status').notNull(),
    // RecordingDevice: the console it was recorded on (or imported for).
    device: text('device', { mode: 'json' }).notNull(),
    room: text('room', { mode: 'json' }),
    sampleRate: integer('sample_rate').notNull(),
    bitDepth: integer('bit_depth').notNull(),
    durationMs: integer('duration_ms').notNull(),
    // The computer's sound card it came from, by name and id.
    audioInterface: text('audio_interface').notNull(),
    audioDeviceId: text('audio_device_id'),
    tracks: text('tracks', { mode: 'json' }).notNull(),
    missing: text('missing', { mode: 'json' }),
    // { before: RoutingSnapshot | null, changed: RoutingChange[] }
    routing: text('routing', { mode: 'json' }).notNull(),
    channelNames: text('channel_names', { mode: 'json' }).notNull(),
    imported: text('imported', { mode: 'json' }),
    // ListenTake: what a listen heard it through (the listen tool's take), else null.
    listen: text('listen', { mode: 'json' }),
    // PlanText: why it was interrupted
    error: text('error', { mode: 'json' }),
    // When audio started coming in: the recording's clock starts here.
    startedAt: integer('started_at', { mode: 'timestamp_ms' }),
    pausedAt: integer('paused_at', { mode: 'timestamp_ms' }),
    pausedMs: integer('paused_ms').notNull(),
    // Audio frames lost while recording (the computer fell behind): 0 for a clean take.
    droppedFrames: integer('dropped_frames').notNull().default(0),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('idx_mixing_recordings_created').on(table.createdAt)],
)

/** Notes on a recording: about one track or all, at a moment or the whole take. */
export const mixingRecordingNotes = sqliteTable(
  'mixing_recording_notes',
  {
    id: text('id').primaryKey(),
    recordingId: text('recording_id').notNull(),
    text: text('text').notNull(),
    track: integer('track'),
    // Where in the recording (pauses left out); null: the whole take.
    atMs: integer('at_ms'),
    // 'user' | 'agent' | 'auto' (a pause)
    by: text('by').notNull(),
    agentName: text('agent_name'),
    pausedForMs: integer('paused_for_ms'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    editedAt: integer('edited_at', { mode: 'timestamp_ms' }),
  },
  (table) => [index('idx_mixing_recording_notes_rec').on(table.recordingId)],
)

/** Cached analyses of a finished recording (peaks, levels, sections), by a key naming what was asked. */
export const mixingRecordingAnalyses = sqliteTable(
  'mixing_recording_analyses',
  {
    recordingId: text('recording_id').notNull(),
    key: text('key').notNull(),
    value: text('value', { mode: 'json' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.recordingId, table.key] })],
)

/** The console's state when a recording started and every change while it ran, at its time in the recording. */
export const mixingRecordingTimeline = sqliteTable(
  'mixing_recording_timeline',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    recordingId: text('recording_id').notNull(),
    // Ms into the recording (pauses left out).
    atMs: integer('at_ms').notNull(),
    // 'state' (the whole console at the start) | 'change'
    kind: text('kind').notNull(),
    data: text('data', { mode: 'json' }).notNull(),
  },
  (table) => [
    index('idx_mixing_recording_timeline_rec').on(
      table.recordingId,
      table.atMs,
    ),
  ],
)

/**
 * USB routing the app switched and has yet to put back (playback on USB returns, a recording's sends), per
 * console: what each address was before. Kept until restored, so a crash leaves a banner to restore it.
 */
export const mixingRoutingRestores = sqliteTable(
  'mixing_routing_restores',
  {
    consoleId: text('console_id').notNull(),
    // 'playback' | 'recording': who changed it, and puts it back
    owner: text('owner').notNull(),
    // the recording's id; '' for the playback
    ownerId: text('owner_id').notNull(),
    label: text('label').notNull(),
    // address → value before the change
    before: text('before', { mode: 'json' }).notNull(),
    recordingId: text('recording_id'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.consoleId, table.owner, table.ownerId] }),
  ],
)

/** The remembered choice about a console's USB sends for recording (X Air): approved and declined suggestions. */
export const mixingRecordingPrefs = sqliteTable('mixing_recording_prefs', {
  consoleId: text('console_id').primaryKey(),
  prefs: text('prefs', { mode: 'json' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})
