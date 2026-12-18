import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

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
