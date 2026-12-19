import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'

/**
 * The rows of the agents' memories (Mixing › Memory): the agent's own, one
 * per console ('device', keyed by the saved console's id) and one per room
 * ('room'). Local to this computer. Created by the add-mixing-memory migration.
 */
export const mixingMemoryRows = sqliteTable(
  'mixing_memory_rows',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    // 'agent' | 'device' | 'room'
    scope: text('scope').notNull(),
    scopeKey: text('scope_key').notNull(),
    // 'pinned' | 'observations' | 'history'
    section: text('section').notNull(),
    // Its place in the section, oldest first.
    position: integer('position').notNull(),
    // YYYY-MM-DD
    date: text('date').notNull(),
    topic: text('topic').notNull(),
    text: text('text').notNull(),
    // 'agent' | 'user'
    author: text('author').notNull(),
    agentName: text('agent_name'),
    // YYYY-MM-DD: a person rewrote an agent's row on this day.
    editedOn: text('edited_on'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('idx_mixing_memory_rows_scope').on(table.scope, table.scopeKey),
  ],
)

/**
 * Rows a person deleted, or the old text of rows they rewrote: an agent may
 * never add them again (AI Mixing's memory-removed.json).
 */
export const mixingMemoryRemoved = sqliteTable(
  'mixing_memory_removed',
  {
    scope: text('scope').notNull(),
    scopeKey: text('scope_key').notNull(),
    // The row's text without marks, lower case (rowKey).
    rowKey: text('row_key').notNull(),
    removedAt: integer('removed_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.scope, table.scopeKey, table.rowKey] }),
  ],
)

/**
 * What people wrote in a memory besides rows: their text over a generated
 * summary section (kept until reset), their notes under one, and sections of
 * their own.
 */
export const mixingMemorySections = sqliteTable(
  'mixing_memory_sections',
  {
    scope: text('scope').notNull(),
    scopeKey: text('scope_key').notNull(),
    heading: text('heading').notNull(),
    // 'summary' (a generated section) | 'written' (a section of their own)
    kind: text('kind').notNull(),
    // The person's text: a summary's when they edited it (else NULL), a written section's body.
    text: text('text'),
    notes: text('notes').notNull(),
    // YYYY-MM-DD the summary was edited, and the hash of the data's text then.
    editedOn: text('edited_on'),
    dataHash: text('data_hash'),
    position: integer('position').notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.scope, table.scopeKey, table.heading] }),
  ],
)
