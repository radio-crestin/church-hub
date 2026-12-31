import type { Database } from 'bun:sqlite'
import type { ImportOptions } from '../database'

/**
 * Table groups for selective import
 * Note: configurations is handled dynamically - all tables not in other categories
 */
const IMPORT_TABLES = {
  songs: ['song_categories', 'songs', 'song_slides'],
  bible: ['bible_translations', 'bible_books', 'bible_verses'],
  schedules: [
    'schedules',
    'schedule_items',
    'schedule_bible_passage_verses',
    'schedule_versete_tineri_entries',
  ],
} as const

/**
 * Tables to exclude from configuration import (system/virtual tables)
 */
const EXCLUDED_TABLES = [
  // SQLite internal tables
  'sqlite_sequence',
  // The heavy jobs under way (service/heavy-work)
  'heavy_job_steps',
  // What was shown on this computer's screens: no setting, and only a
  // person's Clear empties it
  'songs_shown',
  'bible_history',
  // FTS virtual tables (will be rebuilt after import)
  'songs_fts',
  'songs_fts_trigram',
  'songs_fts_data',
  'songs_fts_idx',
  'songs_fts_content',
  'songs_fts_docsize',
  'songs_fts_config',
  'songs_fts_trigram_data',
  'songs_fts_trigram_idx',
  'songs_fts_trigram_content',
  'songs_fts_trigram_docsize',
  'songs_fts_trigram_config',
  'schedules_fts',
  'schedules_fts_data',
  'schedules_fts_idx',
  'schedules_fts_content',
  'schedules_fts_docsize',
  'schedules_fts_config',
  'bible_verses_fts',
  'bible_verses_fts_data',
  'bible_verses_fts_idx',
  'bible_verses_fts_content',
  'bible_verses_fts_docsize',
  'bible_verses_fts_config',
  // Drizzle migrations table
  '__drizzle_migrations',
]

interface Table {
  name: string
  /** The columns both databases have: a removed one is left out, a new one keeps its default. */
  columns: string[]
}

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`

/**
 * The tables to take from the attached database `source`: those of the
 * chosen groups, and for the configurations every table in no group.
 */
export function tablesToImport(
  db: Database,
  { songs, bible, schedules, configurations }: ImportOptions,
): Table[] {
  const tablesOf = (schema: 'main' | 'source') =>
    db
      .query<{ name: string }, []>(
        `SELECT name FROM ${schema}.sqlite_master
         WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
      )
      .all()
      .map(({ name }) => name)
  const columnsOf = (schema: 'main' | 'source', table: string) =>
    db
      .query<{ name: string }, []>(
        `PRAGMA ${schema}.table_info(${quoted(table)})`,
      )
      .all()
      .map(({ name }) => name)

  const inSource = tablesOf('source')
  const inApp = new Set(tablesOf('main'))
  const grouped = new Set<string>([
    ...IMPORT_TABLES.songs,
    ...IMPORT_TABLES.bible,
    ...IMPORT_TABLES.schedules,
    ...EXCLUDED_TABLES,
  ])
  const chosen: string[] = [
    ...(songs ? IMPORT_TABLES.songs : []),
    ...(bible ? IMPORT_TABLES.bible : []),
    ...(schedules ? IMPORT_TABLES.schedules : []),
    ...(configurations
      ? inSource.filter((name) => !grouped.has(name) && !name.includes('_fts'))
      : []),
  ]
  return chosen
    .filter((name) => inApp.has(name) && inSource.includes(name))
    .map((name) => {
      const appColumns = new Set(columnsOf('main', name))
      const columns = columnsOf('source', name).filter((c) => appColumns.has(c))
      return { name: quoted(name), columns: columns.map(quoted) }
    })
    .filter(({ columns }) => columns.length > 0)
}
