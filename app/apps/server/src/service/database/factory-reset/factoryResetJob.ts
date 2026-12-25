import { getRawDatabase } from '../../../db/connection'
import { forgetSeededDefaults } from '../../../db/migrations/forgetSeededDefaults'
import { seedBibleTranslations } from '../../../db/migrations/seed-bibles'
import { seedDefaultScreens } from '../../../db/migrations/seed-screens'
import { seedAppSettings } from '../../../db/migrations/seed-settings'
import { seedSongCategories } from '../../../db/migrations/seed-song-categories'
import { seedSongs } from '../../../db/migrations/seed-songs'
import { createLogger } from '../../../utils/logger'
import type { HeavyJob } from '../../heavy-work/types'
import { noteStaleIndexes } from '../../search-index/staleIndexes'

const logger = createLogger('factory-reset')

export interface FactoryResetOptions {
  /** Reset Bible translations to default fixtures (default: false) */
  includeBibles?: boolean
  /** Reset songs and categories to default fixtures (default: false) */
  includeSongs?: boolean
}

/** A whole library replaced in one write: seconds, on a slow PC a minute or two. */
const RESET_LIMIT_MS = 300_000

/** Empties the tables that are reset and puts the defaults back, in one write. */
export const factoryResetJob: HeavyJob<FactoryResetOptions, null> = (
  options,
  work,
) =>
  work.once(
    'reset',
    () => {
      resetTables(options)
      return null
    },
    RESET_LIMIT_MS,
  )

function resetTables({
  includeBibles = false,
  includeSongs = false,
}: FactoryResetOptions): void {
  const db = getRawDatabase()

  // Clear screen-related tables (order matters due to foreign keys)
  logger.debug('Clearing screens and their own slide templates...')
  db.run('DELETE FROM screen_scene_templates')
  db.run('DELETE FROM screens')
  db.run('DELETE FROM slide_templates WHERE bundled_key IS NULL')
  db.run('UPDATE schedules SET template_id = NULL')
  db.run('UPDATE schedule_items SET template_id = NULL')

  // Clear app settings
  logger.debug('Clearing app_settings...')
  db.run('DELETE FROM app_settings')
  forgetSeededDefaults(db, 'setting')
  // New signaling host keys: links and pairing codes shared before stop
  db.run('DELETE FROM server_secrets')

  // Optionally clear and reseed Bible translations
  if (includeBibles) {
    logger.info('Clearing Bible translations...')
    db.run('DELETE FROM bible_verses')
    db.run('DELETE FROM bible_books')
    db.run('DELETE FROM bible_translations')
  }

  // Optionally clear and reseed songs
  if (includeSongs) {
    logger.info('Clearing songs and categories...')
    db.run('DELETE FROM song_slides')
    db.run('DELETE FROM songs')
    db.run('DELETE FROM song_categories')
    forgetSeededDefaults(db, 'song_category')
    forgetSeededDefaults(db, 'songs')
  }

  // Re-seed defaults
  logger.debug('Re-seeding default screens...')
  seedDefaultScreens(db)

  logger.debug('Re-seeding default settings...')
  seedAppSettings(db)

  if (includeSongs) {
    logger.info('Re-seeding default song categories...')
    seedSongCategories(db)
    logger.info('Re-seeding default songs...')
    seedSongs(db)
  }

  if (includeBibles) {
    logger.info('Re-seeding default Bible translations...')
    seedBibleTranslations(db)
  }
  noteStaleIndexes({ songs: includeSongs, bible: includeBibles })
}
