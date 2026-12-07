import { seedOnce } from './seedOnce'
import type { Database } from 'bun:sqlite'
import defaultSongCategories from '../fixtures/default-song-categories.json'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: seed logging
  console.log(`[seed-song-categories:${level}] ${message}`)
}

interface SongCategoryFixture {
  name: string
  priority: number
}

const categoryItem = (name: string) => `song_category:${name}`

/**
 * Seeds the default song categories from the fixture file, each once per
 * database (seedOnce): one the church deleted stays deleted.
 *
 * To update fixtures:
 * 1. Configure song categories in the UI
 * 2. Run: bun run fixtures
 * @throws Error if seeding fails
 */
export function seedSongCategories(db: Database): void {
  const categories = defaultSongCategories as SongCategoryFixture[]

  if (!Array.isArray(categories) || categories.length === 0) {
    log('info', 'No song categories fixtures available, skipping seed')
    return
  }

  log(
    'info',
    `Seeding ${categories.length} song category(ies) from fixtures...`,
  )

  try {
    for (const category of categories) {
      seedOnce(db, categoryItem(category.name), () =>
        db.run(
          `INSERT OR IGNORE INTO song_categories
            (name, priority, created_at, updated_at)
            VALUES (?, ?, unixepoch(), unixepoch())`,
          [category.name, category.priority],
        ),
      )
      log('debug', `Seeded song category: ${category.name}`)
    }

    log('info', `Seeded ${categories.length} song category(ies) from fixtures`)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown error during seeding'
    throw new Error(
      `[seed-song-categories] Failed to seed song categories: ${message}. Ensure the 'song_categories' table exists with columns: name, priority, created_at, updated_at.`,
    )
  }
}
