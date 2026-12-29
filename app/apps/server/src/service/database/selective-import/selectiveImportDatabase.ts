import type { DatabaseImportTask } from './databaseImportJob'
import { getRawDatabase } from '../../../db'
import { createLogger } from '../../../utils/logger'
import { HeavyJobStoppedError } from '../../heavy-work/errors'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'
import { forgetSceneAutomationState } from '../../livestream/obs/scene-automation'
import { indexSavedRows } from '../../search-index/rebuildSearchIndexes'
import { sealDatabaseSecrets } from '../../secret-store/stored-secrets'
import { keepComputerChoices } from '../../settings'
import {
  type ImportOptions,
  type ImportResult,
  importDatabase,
  validateSqliteDatabase,
} from '../database'

const logger = createLogger('database')

const failure = (message: string, error: string): ImportResult => ({
  success: false,
  message,
  requiresRestart: false,
  error,
})

/**
 * Replaces the chosen parts of the library with another database's
 * (databaseImportJob), then writes their search indexes again.
 */
export async function selectiveImportDatabase(
  sourcePath: string,
  options: ImportOptions,
): Promise<ImportResult> {
  if (!(await Bun.file(sourcePath).exists())) {
    return failure('Source file not found', 'Source file does not exist')
  }
  if (!(await validateSqliteDatabase(sourcePath))) {
    return failure(
      'Invalid database file',
      'The selected file is not a valid SQLite database',
    )
  }
  // The whole database replaced, then migrated.
  if (options.copyAndMigrate) return importDatabase(sourcePath)

  const { songs, bible, schedules, configurations } = options
  if (!songs && !bible && !schedules && !configurations) {
    return failure(
      'No categories selected',
      'Please select at least one category to import',
    )
  }
  const putBackChoices = keepComputerChoices(getRawDatabase())
  try {
    await runHeavyJob('database-import', {
      sourcePath,
      options,
    } satisfies DatabaseImportTask)
    if (configurations) putBackChoices(getRawDatabase())
    if (configurations) forgetSceneAutomationState()
    // Configuration rows arrive as the source stored them: plain text from
    // an older version, or sealed on another computer.
    if (configurations) {
      await sealDatabaseSecrets(getRawDatabase(), { forgetUnreadable: true })
    }
    if (songs || schedules || bible) {
      await indexSavedRows({
        songs,
        songsChanged: songs,
        schedules,
        bible,
      })
    }
    return {
      success: true,
      message: 'Data imported successfully.',
      requiresRestart: false,
    }
  } catch (error) {
    if (error instanceof HeavyJobStoppedError) throw error
    const message = error instanceof Error ? error.message : 'Unknown error'
    logger.error(`Selective import failed: ${message}`)
    return failure('Failed to import data', message)
  }
}
