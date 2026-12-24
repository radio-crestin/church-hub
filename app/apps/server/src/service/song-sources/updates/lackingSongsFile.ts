import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname } from 'node:path'

import { sourceCacheFile } from './sourceCacheFile'
import { Database } from 'bun:sqlite'

const fileOf = (sourceId: string) =>
  sourceCacheFile('lacking', sourceId, 'sqlite')

/**
 * Whether a check has kept this source's lacking songs here yet: not when
 * the last one was made by a version that kept them as JSON.
 */
export const hasLackingSongsFile = (sourceId: string) =>
  existsSync(fileOf(sourceId))

/**
 * A source's lacking songs, in an SQLite file of their own: a whole site's
 * are tens of MB, of which a list needs only the titles and an opened song
 * only itself. Kept out of the church's database, being only a cache.
 * Close it after use.
 */
export function openLackingSongsFile(sourceId: string): Database {
  const file = fileOf(sourceId)
  const isNew = !existsSync(file)
  mkdirSync(dirname(file), { recursive: true })
  const db = new Database(file)
  // A check's worker may be saving while a list is read.
  db.run('PRAGMA busy_timeout = 5000')
  if (isNew) {
    rmSync(sourceCacheFile('lacking', sourceId), { force: true })
    db.run(`CREATE TABLE IF NOT EXISTS lacking_songs (
      position INTEGER PRIMARY KEY,
      id TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      source_filename TEXT,
      hymn_number TEXT,
      book TEXT,
      theme TEXT,
      verdict TEXT NOT NULL,
      song TEXT NOT NULL
    )`)
  }
  return db
}
