import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'

/**
 * Every change made to the sound console, whoever made it: a person in
 * Church Hub, automation, an undo, the assistant, or someone on the console
 * itself. Local to this computer (not synced). Created by the
 * add-mixing-changes migration.
 */
export const mixingChanges = sqliteTable(
  'mixing_changes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    // Changes undone together (one override switch, one AI proposal).
    groupId: text('group_id').notNull(),
    // 'operator' | 'console' | 'automation' | 'undo' | 'ai'
    source: text('source').notNull(),
    reason: text('reason'),
    // mixValueKey of the change: `channel:3:level`, `send:1:5:on`, `main:on`.
    paramKey: text('param_key').notNull(),
    // JSON MixValue: the target, the parameter and the value asked for.
    value: text('value').notNull(),
    // JSON boolean | number; NULL when the console's value wasn't known.
    beforeValue: text('before_value'),
    // JSON boolean | number; NULL unless applied.
    afterValue: text('after_value'),
    // 'applied' | 'skipped' | 'put_back' (set for a listen only, and back as it was)
    status: text('status').notNull(),
    // 'locked' | 'protected' | 'step_too_large' | 'rate_limited'
    skipReason: text('skip_reason'),
    undoOf: integer('undo_of'),
    // The effect type change whose new effect reset this setting (CH-323); NULL otherwise.
    resetOf: integer('reset_of'),
    // Kept next to the id so the name survives the user being deleted or renamed.
    userId: integer('user_id'),
    userName: text('user_name'),
    // The agent that made it over MCP ("Claude Code"); NULL otherwise.
    agentName: text('agent_name'),
    // The Church Hub session (terminal tab) the agent ran in; NULL otherwise (CH-339).
    sessionId: text('session_id'),
    // 'console' | 'virtual': which mixer it went to (CH-324).
    mixerKind: text('mixer_kind').notNull().default('console'),
    // The saved console's id (mixing_consoles), 'virtual'; NULL when no console was chosen.
    mixerId: text('mixer_id'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('idx_mixing_changes_group').on(table.groupId),
    index('idx_mixing_changes_undo_of').on(table.undoOf),
    index('idx_mixing_changes_reset_of').on(table.resetOf),
    index('idx_mixing_changes_mixer').on(table.mixerId),
  ],
)

/**
 * Host FX slots: effects this computer runs on the console's USB audio, with
 * the console routing each needs, per saved console. Local to this computer
 * (not synced). Created by the add-mixing-hostfx-slots migration.
 */
export const mixingHostFxSlots = sqliteTable(
  'mixing_hostfx_slots',
  {
    // The saved console's id (mixing_consoles).
    consoleId: text('console_id').notNull(),
    // The slot's name in lowercase-with-dashes: `vocal-plate`.
    slotId: text('slot_id').notNull(),
    name: text('name').notNull(),
    // The return channel's name on the console (12 characters at most).
    label: text('label').notNull(),
    // 'send' | 'insert'
    kind: text('kind').notNull(),
    // 'x32' | 'xair'
    mixerKind: text('mixer_kind').notNull(),
    // JSON HostFxRequest: what was asked (bus, return, channel, USB send).
    request: text('request').notNull(),
    // JSON { [address]: value }: every routing value the slot needs.
    requires: text('requires').notNull(),
    // JSON EngineMapping: the USB channels the engine reads, writes and copies through.
    engine: text('engine').notNull(),
    // JSON RestoreValue[]: what the slot overwrote, written back on remove.
    restore: text('restore').notNull(),
    // JSON string[]: the plan's notes, kept for status.
    notes: text('notes').notNull(),
    // The change-log group of the last apply (undoGroup undoes it).
    groupId: text('group_id'),
    // A latency ping's change-log group while its loop is on the console.
    pingGroupId: text('ping_group_id'),
    // JSON: the effects in order (filled once effects can be added).
    chain: text('chain').notNull().default('[]'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.consoleId, table.slotId] })],
)

/**
 * Host FX saved with a song: each slot's chain as it was, set again when the
 * song comes back. Keyed by the library song's id. Local to this computer
 * (not synced). Created by the add-mixing-song-hostfx migration.
 */
export const mixingSongHostFx = sqliteTable('mixing_song_hostfx', {
  // The library song's id, as text (String(songId)).
  songId: text('song_id').primaryKey(),
  // JSON SongHostFxSlot[]: each slot's id, name and chain.
  slots: text('slots').notNull(),
  savedAt: integer('saved_at', { mode: 'timestamp_ms' }).notNull(),
})

/**
 * Whole scenes of the console: snapshots (taken, captured, imported) and
 * console backups (made on connect and on demand). Kept in the database so
 * Church Hub's own backups carry them. Created by add-mixing-scenes.
 */
export const mixingScenes = sqliteTable(
  'mixing_scenes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    // 'snapshot' | 'backup' | 'configuration' (a mixer configuration, CH-324) | 'default' (its default one, CH-424)
    kind: text('kind').notNull(),
    // 'manual' | 'capture' | 'connect' | 'import' | 'restore'
    origin: text('origin').notNull(),
    // The saved console it was read from (Settings › Mixing › Devices); NULL when unknown (imported).
    consoleId: text('console_id'),
    // 'x32' | 'xair': which scene layout the lines follow.
    family: text('family').notNull(),
    name: text('name').notNull(),
    // The console's .scn lines, one node per line.
    scn: text('scn').notNull(),
    nodeCount: integer('node_count').notNull(),
    // JSON array of the nodes the console never answered for when it was read; NULL when whole.
    missing: text('missing'),
    // sha256 of the lines: a connect backup the same as the newest isn't kept twice.
    hash: text('hash').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('idx_mixing_scenes_kind').on(table.kind, table.consoleId)],
)

/** Moments in a service marked in the Changes view ("Sermon", "Worship"). */
export const mixingLocators = sqliteTable(
  'mixing_locators',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    // The moment it marks (Unix ms).
    at: integer('at', { mode: 'timestamp_ms' }).notNull(),
    // What happened there, for people and agents; '' when nothing was written.
    note: text('note').notNull().default(''),
    // The recording that ran when it was put; its notes show it (listRecordingNotes).
    recordingId: text('recording_id'),
    // Where in that recording (pauses left out); null: the whole take.
    recordingAtMs: integer('recording_at_ms'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('idx_mixing_locators_at').on(table.at)],
)

/**
 * The Listen on now (one strip soloed alone on the phones), per saved
 * console, with the console's solos from before it: a reconnect or a restart
 * keeps it, so ending it still puts the person's own solos back. Local to
 * this computer (not synced). Created by the add-mixing-listens migration.
 */
export const mixingListens = sqliteTable('mixing_listens', {
  // The saved console's id (mixing_consoles): one listen per console.
  consoleId: text('console_id').primaryKey(),
  // This listen's own id: an agent's capture ends only its own listen.
  id: text('id').notNull(),
  // "ch/05", "bus/1", "lr"
  strip: text('strip').notNull(),
  // "Ch 5"
  label: text('label').notNull(),
  soloSwitch: integer('solo_switch').notNull(),
  // 'pfl' | 'afl' | null
  mode: text('mode'),
  modeAddress: text('mode_address'),
  since: integer('since', { mode: 'timestamp_ms' }).notNull(),
  // JSON Listener: { userId, agent }
  by: text('by').notNull(),
  // JSON SoloState: the console's solos before the listen.
  saved: text('saved').notNull(),
})

/**
 * Monitor routings: a mix this computer put on the console's USB sends to
 * stream it to phones (monitor audio), with what that overwrote, per saved
 * console. Local to this computer (not synced). Created by the
 * add-mixing-monitor-routings migration.
 */
export const mixingMonitorRoutings = sqliteTable(
  'mixing_monitor_routings',
  {
    // The saved console's id (mixing_consoles).
    consoleId: text('console_id').notNull(),
    // 'main' | 'bus-3'
    mixKey: text('mix_key').notNull(),
    // JSON MixRef: { kind: 'main' } | { kind: 'bus', number }
    mix: text('mix').notNull(),
    // 'x32' | 'xair'
    mixerKind: text('mixer_kind').notNull(),
    // "Bus 3 'Iosif IEM'"
    label: text('label').notNull(),
    // JSON number[]: the USB sends carrying the mix, Main L then R.
    usbChannels: text('usb_channels').notNull(),
    // JSON { [address]: value }: every routing value the monitor needs.
    requires: text('requires').notNull(),
    // JSON RestoreValue[]: what the routing overwrote, written back on release.
    restore: text('restore').notNull(),
    // The change-log group of the last apply (undoGroup undoes it).
    groupId: text('group_id'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.consoleId, table.mixKey] })],
)

/**
 * Ring-outs: a mic's gain raised into a mix until it rang, with the notches
 * that held it and where the gain was left, kept for the Rooms page and
 * ringout_undo. Local to this computer (not synced). Created by the
 * add-mixing-ringouts migration.
 */
export const mixingRingouts = sqliteTable(
  'mixing_ringouts',
  {
    id: text('id').primaryKey(),
    // The saved console's id (mixing_consoles); null for one never saved.
    consoleId: text('console_id'),
    consoleName: text('console_name').notNull(),
    roomId: text('room_id').notNull(),
    micChannel: integer('mic_channel').notNull(),
    // JSON StripTarget: the bus or the main the mic was rung out into.
    intoTarget: text('into_target').notNull(),
    // 'send' | 'output'
    raise: text('raise').notNull(),
    // The change set its writes are in (mixing_changes.group_id).
    groupId: text('group_id').notNull(),
    // The console backup taken before it (mixing_scenes.id).
    backupId: integer('backup_id'),
    // JSON { userId, agent }
    by: text('by').notNull(),
    // JSON RingOutResult; null while it runs.
    result: text('result'),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }).notNull(),
    finishedAt: integer('finished_at', { mode: 'timestamp_ms' }),
    undoneAt: integer('undone_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    index('idx_mixing_ringouts_room').on(table.roomId, table.startedAt),
  ],
)

/**
 * The virtual mixers' saved configurations (CH-324): their settings by
 * section, as JSON. Local to this computer (not synced). Created by the
 * add-mixing-virtual-configs migration.
 */
export const mixingVirtualConfigs = sqliteTable('mixing_virtual_configs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  // The virtual mixer it is of; `virtual` is the ready-made one (added by add-virtual-config-mixer).
  mixerId: text('mixer_id').notNull().default('virtual'),
  name: text('name').notNull(),
  // JSON { [section]: settings }: `hostFx` (each slot's chain), `broadcast` (CH-299).
  settings: text('settings').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

/**
 * Mix changes an agent proposes for one mixer, kept until a person applies
 * or dismisses them (CH-325). Local to this computer. Created by the
 * add-mixing-proposals migration.
 */
export const mixingProposals = sqliteTable(
  'mixing_proposals',
  {
    id: text('id').primaryKey(),
    // The agent that proposed it ("Claude Code"); NULL for a playbook step without one.
    agent: text('agent'),
    // The Church Hub session it came from (its terminal id); NULL from an agent outside one.
    sessionId: text('session_id'),
    reason: text('reason').notNull(),
    // What it measured or heard that led to it: numbers, in plain words.
    evidence: text('evidence'),
    // 'console' | 'virtual', and the mixer's id (a saved console's, 'virtual').
    mixerKind: text('mixer_kind').notNull(),
    mixerId: text('mixer_id').notNull(),
    // JSON MixValue[]: the values it proposes.
    changes: text('changes').notNull(),
    // 'pending' | 'applied' | 'dismissed'
    status: text('status').notNull(),
    // The change group an applied proposal wrote (undone as one in Changes).
    groupId: text('group_id'),
    // The console backup taken just before it was applied (mixing_scenes).
    snapshotId: integer('snapshot_id'),
    // How many of its values the safety rules held back when applied.
    skipped: integer('skipped').notNull().default(0),
    playbookId: text('playbook_id'),
    step: integer('step'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    decidedAt: integer('decided_at', { mode: 'timestamp_ms' }),
    // The person who applied or dismissed it.
    decidedBy: integer('decided_by'),
  },
  (table) => [
    index('idx_mixing_proposals_status').on(table.status, table.createdAt),
  ],
)
