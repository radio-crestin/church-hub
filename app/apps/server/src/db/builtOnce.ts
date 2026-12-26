import type { BunSQLiteDatabase } from 'drizzle-orm/bun-sqlite'

import { getDatabase } from './connection'
import type * as schema from './schema'

type AppDatabase = BunSQLiteDatabase<typeof schema>

/**
 * A query built once for the open database, for one asked at every request:
 * Drizzle takes about a millisecond to build it, SQLite far less to answer.
 */
export function builtOnce<Query>(
  build: (db: AppDatabase) => Query,
): () => Query {
  let builtFor: AppDatabase | null = null
  let query: Query
  return () => {
    const db = getDatabase()
    if (db !== builtFor) {
      query = build(db)
      builtFor = db
    }
    return query
  }
}
