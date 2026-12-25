import { existsSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

import type { Database } from 'bun:sqlite'
import { syncFolder } from '../../service/music/syncFolder'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: seed logging
  console.log(`[seed-music:${level}] ${message}`)
}

const SAMPLE_FOLDER_NAME = 'Sample Hymns'
const SAMPLE_DIR = 'sample-hymns'
/** Where the hymns were before they moved into the client (v0.1.114). */
const LEGACY_SAMPLE_DIR = 'sample-music'

/**
 * The bundled sample hymns (openly licensed, see LICENSES.txt next to them),
 * shipped with the client so the demo plays them too: the client the server
 * serves (CLIENT_DIST_PATH, the app's resources when packaged), else
 * app/apps/client/public in development (this file is
 * app/apps/server/src/db/migrations/seed-music.ts).
 */
function getSampleMusicDir(): string | null {
  const clientDist = process.env.CLIENT_DIST_PATH
  const dir = clientDist
    ? resolve(clientDist, SAMPLE_DIR)
    : join(import.meta.dir, '../../../../client/public', SAMPLE_DIR)
  return existsSync(dir) ? dir : null
}

/**
 * A fresh install's music library starts with the bundled sample hymns, and
 * so does one whose library is still empty. The sample folder is pointed at
 * this run's copy and rescanned on every start: the app's own folder moves
 * (a Linux AppImage mounts at a new path each launch, macOS may run a moved
 * app from a random path, an update replaces the hymns), and a library left
 * on the old path lists hymns that no longer play. Users with their own
 * folders and no sample one get nothing added.
 */
export function seedSampleMusic(db: Database): void {
  const musicDir = getSampleMusicDir()
  if (!musicDir) {
    log('warning', 'Sample music directory not found, skipping seed')
    return
  }

  const folderId = getOrCreateSampleFolder(db, musicDir)
  if (folderId === null) return

  // Reading the audio tags is async; the library fills in moments after start.
  void syncFolder(folderId).then((result) => {
    if (!result.success) {
      log(
        'error',
        `Scanning the sample hymns failed: ${result.errors.join('; ')}`,
      )
    }
  })
}

function getOrCreateSampleFolder(
  db: Database,
  musicDir: string,
): number | null {
  const folders = db
    .query<{ id: number; path: string }, []>(
      'SELECT id, path FROM music_folders',
    )
    .all()
  const current = folders.find((folder) => folder.path === musicDir)
  if (current) return current.id

  const moved = folders.find(isOldSampleFolder)
  if (moved) {
    moveSampleFolder(db, moved, musicDir)
    return moved.id
  }

  if (folders.length > 0) {
    log('debug', 'The user has their own music folders, skipping sample hymns')
    return null
  }

  log('info', `Adding the sample hymns from: ${musicDir}`)
  return db
    .query<{ id: number }, [string, string]>(
      `INSERT INTO music_folders (path, name, is_recursive, file_count, created_at, updated_at)
       VALUES (?, ?, 0, 0, unixepoch(), unixepoch()) RETURNING id`,
    )
    .get(musicDir, SAMPLE_FOLDER_NAME)!.id
}

/**
 * The sample folder of an earlier run: the legacy resources folder, or a
 * copy of the app's that is gone (an AppImage's old mount). A user's own
 * folder of that name that still exists stays theirs.
 */
function isOldSampleFolder({ path }: { path: string }): boolean {
  const name = basename(path)
  return (
    name === LEGACY_SAMPLE_DIR || (name === SAMPLE_DIR && !existsSync(path))
  )
}

/**
 * Points the sample folder and its files at this run's copy, keeping their
 * ids, so playlists and programs that hold a hymn still play it, and their
 * songs' links, which name them by path.
 */
function moveSampleFolder(
  db: Database,
  folder: { id: number; path: string },
  musicDir: string,
): void {
  log('info', `Moving the sample hymns from ${folder.path} to ${musicDir}`)
  db.transaction(() => {
    db.query(
      'UPDATE music_folders SET path = ?, updated_at = unixepoch() WHERE id = ?',
    ).run(musicDir, folder.id)
    const files = db
      .query<{ id: number; path: string }, [number]>(
        'SELECT id, path FROM music_files WHERE folder_id = ?',
      )
      .all(folder.id)
    const setPath = db.query('UPDATE music_files SET path = ? WHERE id = ?')
    const setLinkPath = db.query(
      'UPDATE song_music_links SET path = ? WHERE path = ?',
    )
    for (const file of files) {
      const path = join(musicDir, basename(file.path))
      setPath.run(path, file.id)
      setLinkPath.run(path, file.path)
    }
  })()
}
