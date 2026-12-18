import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * Pages agents show in Mixing (page_show): a chart, a table, a comparison,
 * kept as their source and rendered on demand into a sandboxed HTML page.
 * Local to this computer (not synced). Created by the add-mixing-pages
 * migration.
 */
export const mixingPages = sqliteTable(
  'mixing_pages',
  {
    // The title's slug and 6 hex digits: `eq-comparison-3fa2c1`.
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    // 'html' | 'jsx'
    kind: text('kind').notNull(),
    source: text('source').notNull(),
    // JSON the page reads (churchHub.data, window.DATA); NULL for none.
    data: text('data'),
    // false: an html page keeps its own look (no Church Hub stylesheet).
    kit: integer('kit', { mode: 'boolean' }).notNull().default(true),
    // Bumped on every update: the app reloads the page when it changes.
    version: integer('version').notNull(),
    // JSON PageError[]: the last 5 the app saw, cleared by a new version.
    errors: text('errors').notNull().default('[]'),
    // JSON PageLive: the live sources the app pushes to it; NULL when never live.
    live: text('live'),
    // 'agent' | 'user', and the agent's display name.
    authorKind: text('author_kind').notNull(),
    agentName: text('agent_name'),
    // When an agent last asked the app to show it.
    shownAt: integer('shown_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('idx_mixing_pages_updated').on(table.updatedAt)],
)
