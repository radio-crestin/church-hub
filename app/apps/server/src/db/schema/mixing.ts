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
    // 'applied' | 'skipped'
    status: text('status').notNull(),
    // 'locked' | 'protected' | 'step_too_large' | 'rate_limited'
    skipReason: text('skip_reason'),
    undoOf: integer('undo_of'),
    // Kept next to the id so the name survives the user being deleted or renamed.
    userId: integer('user_id'),
    userName: text('user_name'),
    // The agent that made it over MCP ("Claude Code"); NULL otherwise.
    agentName: text('agent_name'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('idx_mixing_changes_group').on(table.groupId),
    index('idx_mixing_changes_undo_of').on(table.undoOf),
  ],
)

/**
 * The parameters the operator moved: automation and the assistant leave them
 * alone until resumed. Cleared when the console is disconnected.
 */
export const mixingLocks = sqliteTable('mixing_locks', {
  paramKey: text('param_key').primaryKey(),
  // JSON MixTarget
  target: text('target').notNull(),
  // 'on' | 'level'
  param: text('param').notNull(),
  lockedAt: integer('locked_at', { mode: 'timestamp_ms' }).notNull(),
})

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
