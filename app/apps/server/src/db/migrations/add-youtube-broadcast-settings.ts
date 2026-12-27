import type { Database } from 'bun:sqlite'
import { withoutListedItems } from '../../service/livestream/youtube/chapters/without-listed-items'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: migration logging
  console.log(`[add-youtube-broadcast-settings:${level}] ${message}`)
}

/**
 * The YouTube broadcast settings the operator sets on the YouTube settings
 * page, each sent when a broadcast is created. DVR starts off, auto-start and
 * auto-stop on (what every broadcast had until now). Of what is shown during
 * the stream, the description and its timeline list the Bible verses.
 *
 * Idempotent: adds only the columns a database lacks.
 */
const COLUMNS: [name: string, definition: string][] = [
  ['category_id', 'TEXT'],
  ['tags', "TEXT NOT NULL DEFAULT '[]'"],
  ['made_for_kids', 'INTEGER NOT NULL DEFAULT 0'],
  ['latency_preference', "TEXT NOT NULL DEFAULT 'normal'"],
  ['enable_dvr', 'INTEGER NOT NULL DEFAULT 0'],
  ['enable_auto_start', 'INTEGER NOT NULL DEFAULT 1'],
  ['enable_auto_stop', 'INTEGER NOT NULL DEFAULT 1'],
  ['thumbnail_url', 'TEXT'],
  ['description_verses', 'INTEGER NOT NULL DEFAULT 1'],
  ['description_songs', 'INTEGER NOT NULL DEFAULT 0'],
  ['timeline_verses', 'INTEGER NOT NULL DEFAULT 1'],
  ['timeline_songs', 'INTEGER NOT NULL DEFAULT 0'],
]

/**
 * Up to v0.1.119 one switch, `description_chapters`, listed every song and
 * verse. Who had it off keeps the verses off; the saved description loses the
 * songs and verses it took from a past broadcast picked as the template.
 */
function takeOverDescriptionChapters(db: Database): void {
  db.run(`UPDATE youtube_config SET
    description_verses = description_chapters,
    timeline_verses = description_chapters`)
  const configs = db
    .query<{ id: number; description: string }, []>(
      'SELECT id, description FROM youtube_config',
    )
    .all()
  for (const { id, description } of configs) {
    db.run('UPDATE youtube_config SET description = ? WHERE id = ?', [
      withoutListedItems(description),
      id,
    ])
  }
}

export function addYouTubeBroadcastSettings(db: Database): void {
  const existing = new Set(
    db
      .query<{ name: string }, []>('PRAGMA table_info(youtube_config)')
      .all()
      .map((col) => col.name),
  )
  db.transaction(() => {
    for (const [name, definition] of COLUMNS) {
      if (existing.has(name)) continue
      log('info', `Adding "${name}" to youtube_config`)
      db.run(`ALTER TABLE youtube_config ADD COLUMN ${name} ${definition}`)
    }

    if (!existing.has('description_chapters')) return
    // Both are there when v0.1.119 ran again after a newer version.
    if (!existing.has('description_verses')) takeOverDescriptionChapters(db)
    log('info', 'Dropping "description_chapters" from youtube_config')
    db.run('ALTER TABLE youtube_config DROP COLUMN description_chapters')
  })()
}
