import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * Console setups (Mixing › Settings › Console setup): each proposed layout of the
 * whole console, its plan, the settings it writes and its review diff, then,
 * once applied, the console's scene lines read just before (to undo it), the
 * change group it was written in and what it saved on the stage and in the
 * performer book. Lists and objects as JSON. Created by the
 * add-mixing-console-setups migration.
 */
export const mixingConsoleSetups = sqliteTable(
  'mixing_console_setups',
  {
    id: text('id').primaryKey(),
    roomId: text('room_id').notNull(),
    /** proposed, awaiting-approval, applied, undone or superseded. */
    status: text('status').notNull(),
    consoleKind: text('console_kind').notNull(),
    request: text('request').notNull(),
    plan: text('plan').notNull(),
    settings: text('settings').notNull(),
    diff: text('diff').notNull(),
    skipped: text('skipped').notNull(),
    beforeLines: text('before_lines'),
    written: text('written'),
    changeGroupId: text('change_group_id'),
    performersBefore: text('performers_before'),
    stageMoves: text('stage_moves'),
    createdBy: text('created_by').notNull(),
    requestedBy: text('requested_by'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    appliedAt: integer('applied_at', { mode: 'timestamp_ms' }),
    undoneAt: integer('undone_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    index('idx_mixing_console_setups_room').on(table.roomId, table.createdAt),
  ],
)
