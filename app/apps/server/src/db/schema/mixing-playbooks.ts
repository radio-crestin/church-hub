import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * Mixing's playbooks written on this computer: a person's or an agent's own,
 * and customized copies of the built-in ones (same id; deleting the copy
 * resets the built-in). Not synced. Created by the add-mixing-playbooks
 * migration.
 */
export const mixingPlaybooks = sqliteTable('mixing_playbooks', {
  id: text('id').primaryKey(),
  markdown: text('markdown').notNull(),
  // Customized copy: sha256 (first 16 hex) of the built-in it started from or
  // was kept against; NULL for the user's own playbooks.
  builtinBase: text('builtin_base'),
  // 'agent' | 'user'
  authorKind: text('author_kind').notNull(),
  // The agent's display name ("Claude Code"); NULL for a person.
  authorAgent: text('author_agent'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
})

/**
 * Where each agent (by name) or person (`user:<id>`) is in a playbook, as it
 * reports it with playbook_progress. Rows older than 12 hours are dropped.
 */
export const mixingPlaybookRuns = sqliteTable('mixing_playbook_runs', {
  key: text('key').primaryKey(),
  agent: text('agent'),
  playbookId: text('playbook_id').notNull(),
  playbookTitle: text('playbook_title').notNull(),
  step: integer('step').notNull(),
  totalSteps: integer('total_steps').notNull(),
  stepTitle: text('step_title').notNull(),
  // 'running' | 'waiting-for-user' | 'done' | 'failed' | 'stopped'
  status: text('status').notNull(),
  note: text('note'),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  // The Church Hub agent session reporting it (its chat gets each step); NULL for an agent outside Church Hub.
  sessionId: text('session_id'),
})

/**
 * A Sunday's marks: each playbook step done or skipped on a day, by an agent
 * (playbook_progress) or a person (the step's Done and Skip). A step whose
 * check Church Hub sees done needs none. Created by the
 * add-mixing-playbook-marks migration; rows older than a week are dropped.
 */
export const mixingPlaybookMarks = sqliteTable(
  'mixing_playbook_marks',
  {
    // The local date, YYYY-MM-DD.
    day: text('day').notNull(),
    playbookId: text('playbook_id').notNull(),
    step: integer('step').notNull(),
    // 'done' | 'skipped'
    state: text('state').notNull(),
    // The agent's display name; NULL for a person.
    byAgent: text('by_agent'),
    byUserId: integer('by_user_id'),
    note: text('note'),
    markedAt: integer('marked_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.day, table.playbookId, table.step] }),
  ],
)
