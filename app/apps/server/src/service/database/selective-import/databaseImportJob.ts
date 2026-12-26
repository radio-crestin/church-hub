import { withoutSlideTriggers } from './slideTriggers'
import { tablesToImport } from './tablesToImport'
import { getRawDatabase } from '../../../db'
import { createLogger } from '../../../utils/logger'
import type { HeavyJob } from '../../heavy-work/types'
import { noteStaleIndexes } from '../../search-index/staleIndexes'
import type { ImportOptions } from '../database'

const logger = createLogger('database')

export interface DatabaseImportTask {
  sourcePath: string
  options: ImportOptions
}

/** A whole library replaced in one write: seconds, on a slow PC a minute or two. */
const REPLACE_LIMIT_MS = 300_000

/**
 * Replaces the chosen tables with another database's, all in one write:
 * whatever stops it, either every one is replaced or none. Reading goes on
 * meanwhile, and what is saved waits for its turn.
 */
export const databaseImportJob: HeavyJob<DatabaseImportTask, void> = async (
  { sourcePath, options },
  work,
) => {
  const db = getRawDatabase()
  db.run('ATTACH ? AS source', [sourcePath])
  // The tables are replaced one after another, parents first.
  db.run('PRAGMA foreign_keys = OFF')
  try {
    const tables = tablesToImport(db, options)
    logger.info(`Importing tables: ${tables.map((t) => t.name).join(', ')}`)
    await work.once(
      'replace',
      () =>
        withoutSlideTriggers(db, () => {
          for (const { name, columns } of tables) {
            const list = columns.join(', ')
            db.run(`DELETE FROM main.${name}`)
            db.run(
              `INSERT INTO main.${name} (${list}) SELECT ${list} FROM source.${name}`,
            )
          }
          noteStaleIndexes(options)
        }),
      REPLACE_LIMIT_MS,
    )
  } finally {
    db.run('PRAGMA foreign_keys = ON')
    db.run('DETACH source')
  }
}
