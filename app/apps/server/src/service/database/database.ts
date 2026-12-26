import { copyFile, stat, unlink } from 'node:fs/promises'

import { copyFileInParts } from './copyFileInParts'
import { moveFile } from './moveFile'
import { Database } from 'bun:sqlite'
import {
  closeDatabase,
  getRawDatabase,
  initializeDatabase,
} from '../../db/connection'
import { saveWaitingWrites } from '../../db/writeSoon'
import { createLogger } from '../../utils/logger'
import { getDatabasePath, getDataDir } from '../../utils/paths'
import { inDatabaseTurn } from '../backup/worker/inDatabaseTurn'
import { runHeavyJob, withHeavyJobsPaused } from '../heavy-work/runHeavyJob'
import { saveInterruptedSlide } from '../interrupted-slide/interruptedRow'
import { forgetSceneAutomationState } from '../livestream/obs/scene-automation'
import { savePresentationRow } from '../presentation/state/presentationRow'
import { refreshPresentedSong } from '../presented-song/refreshPresentedSong'
import { tellPagesSongsChanged } from '../presented-song/tellPagesSongsChanged'
import { keepComputerChoices } from '../settings'
import { forgetCheckedSources } from '../song-sources/updates/forgetCheckedSources'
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
export async function validateSqliteDatabase(
  filePath: string,
): Promise<boolean> {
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
 * Cloud sync is stopped meanwhile: a cycle under way belongs to the database
 * it read.
 * A backup's snapshot being read ends first (inDatabaseTurn), and the heavy
 * jobs, with connections of their own, start again after.
 * The new one is copied next to it first (`onCopied` hears how far that is),
 * while the app goes on with the current one: only the swap closes it.
 */
export function importDatabase(
  sourcePath: string,
  onCopied?: (done: number, total: number) => void,
): Promise<ImportResult> {
  return withCloudSyncStopped(() =>
    inDatabaseTurn(async () => {
      await copyJournalAway()
      return withHeavyJobsPaused(async () => {
        const putBackChoices = keepComputerChoices(getRawDatabase())
        const replaced = await replaceDatabase(sourcePath, onCopied)
        if (replaced.success) putBackChoices(getRawDatabase())
        // What the song sync checked and synced was the other database's.
        forgetCheckedSources()
        if (replaced.success) {
          refreshPresentedSong()
          tellPagesSongsChanged()
        }
        return replaced
      })
    }),
  )
}

/** The journal may be large after a service: a helper copies it, not step 5. */
async function copyJournalAway(): Promise<void> {
  try {
    await runHeavyJob('database-checkpoint', null)
  } catch (error) {
    logger.warning(`The journal is copied as the database closes: ${error}`)
  }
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
      // The projector goes on with what it shows, and a slide that waits to
      // be put back goes on waiting.
      savePresentationRow()
      saveInterruptedSlide()
      forgetSceneAutomationState()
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
