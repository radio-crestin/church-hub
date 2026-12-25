import { copyFile, stat, unlink } from 'node:fs/promises'

import { copyFileInParts } from './copyFileInParts'
import { moveFile } from './moveFile'
import { Database, type SQLQueryBindings } from 'bun:sqlite'
import {
  closeDatabase,
  getRawDatabase,
  initializeDatabase,
} from '../../db/connection'
import { saveWaitingWrites } from '../../db/writeSoon'
import { createLogger } from '../../utils/logger'
import { getDatabasePath, getDataDir } from '../../utils/paths'
import { inDatabaseTurn } from '../backup/worker/inDatabaseTurn'
import { rebuildSearchIndex as rebuildBibleSearchIndex } from '../bible/search'
import { withHeavyJobsPaused } from '../heavy-work/runHeavyJob'
import { savePresentationRow } from '../presentation/state/presentationRow'
import { rebuildScheduleSearchIndex } from '../schedules/search'
import { sealDatabaseSecrets } from '../secret-store/stored-secrets'
import { withSongUpdatesPaused } from '../song-sources/updates/songUpdatesRunner'
import { rebuildSearchIndex as rebuildSongsSearchIndex } from '../songs/search'
import { withCloudSyncStopped } from '../sync/cloud/runCloudSyncCycle'

const logger = createLogger('database')

export interface DatabaseInfo {
  path: string
  dataDir: string
  sizeBytes: number
}

export interface ImportResult {
  success: boolean
  message: string
  requiresRestart: boolean
  error?: string
}

export interface ImportOptions {
  songs: boolean
  bible: boolean
  schedules: boolean
  configurations: boolean
  /** When true, copies the entire database and runs migrations to update schema */
  copyAndMigrate?: boolean
}

/**
 * Gets information about the current database
 */
export async function getDatabaseInfo(): Promise<DatabaseInfo> {
  const path = getDatabasePath()
  const dataDir = getDataDir()

  let sizeBytes = 0
  try {
    const stats = await stat(path)
    sizeBytes = stats.size
  } catch {
    // File might not exist yet
  }

  return {
    path,
    dataDir,
    sizeBytes,
  }
}

/**
 * Validates that a file is a valid SQLite database by checking the header
 * We can't use PRAGMA integrity_check because WAL-mode databases fail in readonly mode
 */
async function validateSqliteDatabase(filePath: string): Promise<boolean> {
  try {
    // SQLite files start with "SQLite format 3\0"
    const file = Bun.file(filePath)
    const header = await file.slice(0, 16).text()
    return header.startsWith('SQLite format 3')
  } catch {
    return false
  }
}

/**
 * Imports a database from the specified path, replacing the current database
 * Creates a backup of the current database before replacing
 * Properly handles WAL mode by serializing the source database
 * The song updates' worker, the other connection to it, is stopped meanwhile,
 * and so is cloud sync: a cycle under way belongs to the database it read.
 * A backup's snapshot being read ends first (inDatabaseTurn), and the heavy
 * jobs, with connections of their own, start again after.
 * The new one is copied next to it first (`onCopied` hears how far that is),
 * while the app goes on with the current one: only the swap closes it.
 */
export function importDatabase(
  sourcePath: string,
  onCopied?: (done: number, total: number) => void,
): Promise<ImportResult> {
  return withSongUpdatesPaused(() =>
    withCloudSyncStopped(() =>
      inDatabaseTurn(() =>
        withHeavyJobsPaused(() => replaceDatabase(sourcePath, onCopied)),
      ),
    ),
  )
}

async function replaceDatabase(
  sourcePath: string,
  onCopied?: (done: number, total: number) => void,
): Promise<ImportResult> {
  const destPath = getDatabasePath()
  const backupPath = `${destPath}.backup`
  const incomingPath = `${destPath}.incoming`

  try {
    // 1. Validate source file exists
    try {
      await stat(sourcePath)
    } catch {
      return {
        success: false,
        message: 'Source file not found',
        requiresRestart: false,
        error: 'Source file does not exist',
      }
    }

    // 2. Validate source is a valid SQLite database
    const isValid = await validateSqliteDatabase(sourcePath)
    if (!isValid) {
      return {
        success: false,
        message: 'Invalid database file',
        requiresRestart: false,
        error: 'The selected file is not a valid SQLite database',
      }
    }

    // 3. If source has WAL file, try to checkpoint it (requires write access)
    // Skip if readonly or no WAL - exported backups typically don't have WAL files
    const sourceWalPath = `${sourcePath}-wal`
    try {
      const walExists = await Bun.file(sourceWalPath).exists()
      if (walExists) {
        // Only attempt checkpoint if WAL exists and we can open with write access
        try {
          const sourceDb = new Database(sourcePath)
          sourceDb.run('PRAGMA wal_checkpoint(TRUNCATE)')
          sourceDb.close()
        } catch {
          // If checkpoint fails (readonly file), just copy the files as-is
        }
      }
    } catch {
      // Ignore WAL check errors
    }

    // 4. The new database, whole and next to the current one, still in use
    await copyFileInParts(sourcePath, incomingPath, onCopied)

    // 5. The current one, whole in its file, is closed
    const currentSqlite = getRawDatabase()
    try {
      currentSqlite.run('PRAGMA wal_checkpoint(TRUNCATE)')
    } catch {
      // If checkpoint fails, continue anyway
    }

    saveWaitingWrites()
    closeDatabase()

    // 6. Keep the current database to fall back on
    let backedUp = true
    try {
      await moveFile(destPath, backupPath)
    } catch (error) {
      // A new or empty database may have nothing to keep
      logger.warning(`Could not back up the current database: ${error}`)
      backedUp = false
    }

    // 7. Remove old WAL and SHM files if they exist
    await unlink(`${destPath}-wal`).catch(() => {})
    await unlink(`${destPath}-shm`).catch(() => {})

    // 8. Swap the source in and reopen; from here on a failure must reopen
    // the previous database, or the server is left with none until restart
    try {
      await moveFile(incomingPath, destPath)
      await initializeDatabase()
      // The projector goes on with what it shows.
      savePresentationRow()
    } catch (error) {
      logger.error(
        `Database import failed after closing the database: ${error}`,
      )
      const reopened = await reopenPreviousDatabase(
        backedUp ? backupPath : null,
        destPath,
      )
      return {
        success: false,
        message: 'Failed to import database',
        requiresRestart: !reopened,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }

    return {
      success: true,
      message: 'Database imported successfully.',
      requiresRestart: false, // No restart needed - we reinitialized in-process
    }
  } catch (error) {
    logger.error(`Database import failed: ${error}`)
    const message = error instanceof Error ? error.message : 'Unknown error'
    return {
      success: false,
      message: 'Failed to import database',
      requiresRestart: false,
      error: message,
    }
  } finally {
    await unlink(incomingPath).catch(() => {})
  }
}

/**
 * Puts the database that was live before a failed import back in place and
 * reopens it. Returns whether the server has a database again.
 */
async function reopenPreviousDatabase(
  backupPath: string | null,
  destPath: string,
): Promise<boolean> {
  if (backupPath) {
    try {
      await copyFile(backupPath, destPath)
    } catch (error) {
      // The failed copy may have left app.db untouched: reopen it as it is
      logger.error(`Could not put the previous database back: ${error}`)
    }
  }
  try {
    await initializeDatabase()
    return true
  } catch (error) {
    logger.error(`Could not reopen the previous database: ${error}`)
    return false
  }
}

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

/**
 * Gets all configuration tables from source database
 * (all tables not in songs, bible, schedules, or excluded)
 */
function getConfigurationTables(sourceDb: Database): string[] {
  // Get all user tables from source database
  const allTables = sourceDb
    .query(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
    )
    .all() as Array<{ name: string }>

  // Combine all known category tables
  const knownTables = new Set([
    ...IMPORT_TABLES.songs,
    ...IMPORT_TABLES.bible,
    ...IMPORT_TABLES.schedules,
    ...EXCLUDED_TABLES,
  ])

  // Filter to get only configuration tables
  return allTables
    .map((t) => t.name)
    .filter((name) => !knownTables.has(name) && !name.includes('_fts'))
}

/**
 * Imports selected data categories from a source database
 * Does not replace the entire database, only imports selected tables
 * Uses transactions and disables foreign keys for performance
 */
export async function selectiveImportDatabase(
  sourcePath: string,
  options: ImportOptions,
): Promise<ImportResult> {
  const startTime = performance.now()

  try {
    // 1. Validate source file exists
    try {
      await stat(sourcePath)
    } catch {
      return {
        success: false,
        message: 'Source file not found',
        requiresRestart: false,
        error: 'Source file does not exist',
      }
    }

    // 2. Validate source is a valid SQLite database
    const isValid = await validateSqliteDatabase(sourcePath)
    if (!isValid) {
      return {
        success: false,
        message: 'Invalid database file',
        requiresRestart: false,
        error: 'The selected file is not a valid SQLite database',
      }
    }

    // 2.5. If copyAndMigrate is true, use full database import which triggers migrations
    if (options.copyAndMigrate) {
      logger.info(
        'Using copy and migrate mode - replacing database and running migrations',
      )
      return await importDatabase(sourcePath)
    }

    // 3. Validate at least one category is selected
    const hasSelection =
      options.songs ||
      options.bible ||
      options.schedules ||
      options.configurations
    if (!hasSelection) {
      return {
        success: false,
        message: 'No categories selected',
        requiresRestart: false,
        error: 'Please select at least one category to import',
      }
    }

    // 4. If source has WAL file, try to checkpoint it
    const sourceWalPath = `${sourcePath}-wal`
    try {
      const walExists = await Bun.file(sourceWalPath).exists()
      if (walExists) {
        try {
          const sourceDb = new Database(sourcePath)
          sourceDb.run('PRAGMA wal_checkpoint(TRUNCATE)')
          sourceDb.close()
        } catch {
          // If checkpoint fails (readonly file), continue anyway
        }
      }
    } catch {
      // Ignore WAL check errors
    }

    // 5. Open source database (we only read from it)
    logger.info(`Opening source database: ${sourcePath}`)
    let sourceDb: Database
    try {
      // Don't use readonly mode as it can cause issues on some platforms
      sourceDb = new Database(sourcePath)
    } catch (openError) {
      const errorMsg =
        openError instanceof Error ? openError.message : String(openError)
      logger.error(`Failed to open source database: ${errorMsg}`)
      return {
        success: false,
        message: 'Failed to open source database',
        requiresRestart: false,
        error: `Cannot open database file: ${errorMsg}`,
      }
    }

    // 6. Get current database connection
    const destDb = getRawDatabase()

    // 7. Build list of tables to import
    const tablesToImport: string[] = []
    if (options.songs) tablesToImport.push(...IMPORT_TABLES.songs)
    if (options.bible) tablesToImport.push(...IMPORT_TABLES.bible)
    if (options.schedules) tablesToImport.push(...IMPORT_TABLES.schedules)
    if (options.configurations) {
      // Dynamically get all configuration tables (everything not in other categories)
      const configTables = getConfigurationTables(sourceDb)
      tablesToImport.push(...configTables)
      logger.debug(`Configuration tables found: ${configTables.join(', ')}`)
    }

    logger.info(`Importing tables: ${tablesToImport.join(', ')}`)

    // 8. Begin transaction and disable foreign keys for performance
    destDb.run('PRAGMA foreign_keys = OFF')
    destDb.run('BEGIN TRANSACTION')

    try {
      for (const tableName of tablesToImport) {
        // Check if table exists in source
        const tableExists = sourceDb
          .query(
            "SELECT name FROM sqlite_master WHERE type='table' AND name = ?",
          )
          .get(tableName)

        if (!tableExists) {
          logger.debug(`Table ${tableName} not found in source, skipping`)
          continue
        }

        // Get column names from source table
        const sourceColumns = sourceDb
          .query(`PRAGMA table_info(${tableName})`)
          .all() as Array<{ name: string }>
        const sourceColumnNames = new Set(sourceColumns.map((c) => c.name))

        // Get column names from destination table
        const destColumns = destDb
          .query(`PRAGMA table_info(${tableName})`)
          .all() as Array<{ name: string }>
        const destColumnNames = new Set(destColumns.map((c) => c.name))

        // Only use columns that exist in BOTH source and destination
        // This handles schema differences (e.g., removed columns)
        const columnNames = sourceColumns
          .map((c) => c.name)
          .filter((name) => destColumnNames.has(name))

        if (columnNames.length === 0) {
          logger.debug(`Table ${tableName} has no common columns, skipping`)
          continue
        }

        // Log schema differences for debugging
        const removedCols = [...sourceColumnNames].filter(
          (c) => !destColumnNames.has(c),
        )
        const addedCols = [...destColumnNames].filter(
          (c) => !sourceColumnNames.has(c),
        )
        if (removedCols.length > 0) {
          logger.debug(
            `Table ${tableName}: skipping columns not in dest: ${removedCols.join(', ')}`,
          )
        }
        if (addedCols.length > 0) {
          logger.debug(
            `Table ${tableName}: dest has new columns (will use defaults): ${addedCols.join(', ')}`,
          )
        }

        // Delete existing data in destination
        logger.debug(`Deleting existing data from ${tableName}`)
        destDb.run(`DELETE FROM ${tableName}`)

        // Read only the common columns from source
        const selectColumns = columnNames.join(', ')
        const rows = sourceDb
          .query<Record<string, SQLQueryBindings>, []>(
            `SELECT ${selectColumns} FROM ${tableName}`,
          )
          .all()

        if (rows.length === 0) {
          logger.debug(`Table ${tableName} is empty in source`)
          continue
        }

        // Build insert statement with only common columns
        const placeholders = columnNames.map(() => '?').join(', ')
        const insertSql = `INSERT INTO ${tableName} (${columnNames.join(', ')}) VALUES (${placeholders})`
        const insertStmt = destDb.prepare(insertSql)

        // Insert rows in batches
        logger.debug(`Inserting ${rows.length} rows into ${tableName}`)
        for (const row of rows) {
          const values = columnNames.map((col) => row[col] ?? null)
          insertStmt.run(...values)
        }
      }

      // 9. Commit transaction
      destDb.run('COMMIT')
      logger.info('Transaction committed successfully')

      // 10. Re-enable foreign keys
      destDb.run('PRAGMA foreign_keys = ON')

      // 11. Close source database
      sourceDb.close()

      // 12. Rebuild FTS indexes for imported categories
      logger.info('Rebuilding search indexes for imported data...')
      if (options.songs) {
        logger.debug('Rebuilding songs FTS index')
        rebuildSongsSearchIndex()
      }
      if (options.schedules) {
        logger.debug('Rebuilding schedules FTS index')
        rebuildScheduleSearchIndex()
      }
      if (options.bible) {
        logger.debug('Rebuilding Bible FTS index')
        rebuildBibleSearchIndex()
      }
      // Configuration rows arrive as the source stored them: plain text from
      // an older version, or sealed on another computer.
      if (options.configurations) {
        await sealDatabaseSecrets(destDb, { forgetUnreadable: true })
      }

      const duration = performance.now() - startTime
      logger.info(`Selective import completed in ${duration.toFixed(2)}ms`)

      return {
        success: true,
        message: 'Data imported successfully.',
        requiresRestart: false,
      }
    } catch (error) {
      // Rollback on error
      try {
        destDb.run('ROLLBACK')
      } catch {
        // Ignore rollback errors
      }
      destDb.run('PRAGMA foreign_keys = ON')
      sourceDb.close()
      throw error
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    logger.error(`Selective import failed: ${message}`)
    return {
      success: false,
      message: 'Failed to import data',
      requiresRestart: false,
      error: message,
    }
  }
}
