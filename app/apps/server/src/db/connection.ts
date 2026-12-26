import { existsSync, readdirSync, unlinkSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { type BunSQLiteDatabase, drizzle } from 'drizzle-orm/bun-sqlite'

import { stampActingUser } from './actingUser'
import { copyDatabaseFile } from './copyDatabaseFile'
import { getAppVersion } from './getAppVersion'
import { type MigrationResult, runMigrations } from './migrations'
import * as schema from './schema'
import { Database } from 'bun:sqlite'
import { noteUpdate } from '../service/after-update/noteUpdate'
import { keepDataOnDowngrade, rememberAppVersion } from '../service/data-notice'
import { loadDataKey } from '../service/secret-store'
import {
  sealDatabaseSecrets,
  sealLegacyCopies,
} from '../service/secret-store/stored-secrets'
import { getDatabasePath } from '../utils/paths'

interface InitializeResult {
  db: BunSQLiteDatabase<typeof schema>
  migrationResult: MigrationResult
}

const DEBUG = process.env.DEBUG === 'true'
const DATABASE_PATH = getDatabasePath()

// `db.query()` caches prepared statements up to this many SQL strings and
// never evicts one: at Bun's default (20) the migrations fill it, and every
// later query is prepared again on each call (10 s of a 26k-song sync).
Database.MAX_QUERY_CACHE_SIZE = 1000

let sqlite: Database | null = null
let db: BunSQLiteDatabase<typeof schema> | null = null

/**
 * Logs debug messages if DEBUG env variable is enabled
 */
function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: logging utility
  console.log(`[db:${level}] ${message}`)
}

const MAX_VERSION_BACKUPS = 3
const VERSION_BACKUP_PATTERN = /^app-v(.+)\.db$/

/**
 * Creates a versioned database backup before migrations run.
 * On first launch of a new version, copies the current app.db to app-v{version}.db.
 * Keeps only the latest MAX_VERSION_BACKUPS versioned files, deleting older ones.
 */
async function createVersionBackup(
  dbPath: string,
  version: string | null,
): Promise<void> {
  if (!version) {
    log('debug', 'Could not determine app version, skipping version backup')
    return
  }

  const dbDir = dirname(dbPath)
  const versionedFile = join(dbDir, `app-v${version}.db`)

  // If this version's backup already exists, nothing to do
  if (existsSync(versionedFile)) {
    log('debug', `Version backup already exists: ${versionedFile}`)
    cleanupOldVersionBackups(dbDir)
    return
  }

  // Copy current database (if it exists) to the versioned backup
  if (existsSync(dbPath)) {
    try {
      await copyDatabaseFile(dbPath, versionedFile)
      log('info', `Created version backup: app-v${version}.db`)
    } catch (err) {
      log('warning', `Failed to create version backup: ${err}`)
    }
  } else {
    log('debug', 'No existing database to back up (fresh install)')
  }

  cleanupOldVersionBackups(dbDir)
}

/**
 * Removes old versioned backups, keeping only the latest MAX_VERSION_BACKUPS.
 * Sorts by file modification time (most recent first).
 */
function cleanupOldVersionBackups(dbDir: string): void {
  try {
    const files = readdirSync(dbDir)
      .filter((f) => VERSION_BACKUP_PATTERN.test(f))
      .map((f) => ({
        name: f,
        path: join(dbDir, f),
        mtime: Bun.file(join(dbDir, f)).lastModified,
      }))
      .sort((a, b) => b.mtime - a.mtime)

    if (files.length <= MAX_VERSION_BACKUPS) return

    for (const file of files.slice(MAX_VERSION_BACKUPS)) {
      log('info', `Removing old version backup: ${file.name}`)
      unlinkSync(file.path)
      // Also remove WAL/SHM files if they exist
      for (const suffix of ['-wal', '-shm']) {
        const sideFile = `${file.path}${suffix}`
        if (existsSync(sideFile)) unlinkSync(sideFile)
      }
    }
  } catch (err) {
    log('warning', `Failed to clean up old version backups: ${err}`)
  }
}

/** The connection settings every connection to the app database uses. */
function applyPragmas(sqlite: Database): void {
  // Enable WAL mode for better concurrency
  sqlite.run('PRAGMA journal_mode = WAL')

  // Enable foreign keys
  sqlite.run('PRAGMA foreign_keys = ON')

  // Set busy timeout to 15 seconds so queries waiting for a lock
  // will retry rather than fail immediately
  sqlite.run('PRAGMA busy_timeout = 15000')

  // RAM optimizations for better performance on slow machines
  // 64MB page cache (negative value = KB)
  sqlite.run('PRAGMA cache_size = -65536')
  // Store temporary tables and indexes in memory
  sqlite.run('PRAGMA temp_store = MEMORY')
  // No memory-mapped I/O: reads go through the page cache above. A mapping
  // of the whole file counted in the app's memory (about 135 MB on a first
  // start) for no gain a user could see.
  sqlite.run('PRAGMA mmap_size = 0')
  // NORMAL sync is safe with WAL and faster than FULL
  sqlite.run('PRAGMA synchronous = NORMAL')
  // Once copied into the database, the journal starts again this small
  sqlite.run('PRAGMA journal_size_limit = 1048576')
  // Allow readers to proceed without acquiring shared locks, so SELECT
  // queries never block writes and long writes never block reads
  sqlite.run('PRAGMA read_uncommitted = ON')
}

/**
 * A worker's connection reads the library once, front to back (the song
 * updates): a large page cache would only add to the server's memory.
 */
function applyWorkerPragmas(sqlite: Database): void {
  // 8MB page cache
  sqlite.run('PRAGMA cache_size = -8192')
  // What it writes stays in the journal: copying it into the database ends
  // with a wait for the disk, and Windows lets nobody read the file
  // meanwhile, so the server waited too, with the slides, up to two seconds
  // on a slow disk. startCheckpoints copies it when no service is on
  sqlite.run('PRAGMA wal_autocheckpoint = 0')
}

/**
 * Initializes the SQLite database connection with Drizzle ORM
 * Creates the data directory if it doesn't exist
 * Returns both the database instance and migration result
 */
export async function initializeDatabase(): Promise<InitializeResult> {
  const logTiming = (label: string, start: number) => {
    // biome-ignore lint/suspicious/noConsole: Startup timing logs
    console.log(
      `[startup] ${label}: ${(performance.now() - start).toFixed(1)}ms`,
    )
  }

  try {
    log('info', `Initializing database at: ${DATABASE_PATH}`)

    // Ensure data directory exists
    let t = performance.now()
    const dbDir = dirname(DATABASE_PATH)
    await mkdir(dbDir, { recursive: true })
    logTiming('db_mkdir', t)
    log('debug', `Data directory ensured: ${dbDir}`)

    // The key secrets are sealed with, before any migration stores one
    t = performance.now()
    await loadDataKey(dbDir)
    logTiming('data_key', t)

    // Keep a copy of data a newer version saved, before this older one's
    // migrations touch it, then the versioned backup
    t = performance.now()
    const version = getAppVersion()
    if (version) {
      await keepDataOnDowngrade(DATABASE_PATH, version)
      noteUpdate(version, existsSync(DATABASE_PATH))
    }
    await createVersionBackup(DATABASE_PATH, version)
    logTiming('db_version_backup', t)

    // Create database connection using Bun's built-in SQLite
    t = performance.now()
    sqlite = new Database(DATABASE_PATH, { create: true })
    logTiming('sqlite_connect', t)

    t = performance.now()
    applyPragmas(sqlite)
    // Its journal is copied into the database by the helpers (startCheckpoints).
    // By this connection only at 1 GB, should they never manage: the first
    // save after a large import would copy all of it, with the slides waiting
    sqlite.run('PRAGMA wal_autocheckpoint = 262144')
    logTiming('sqlite_pragma', t)

    // Initialize Drizzle ORM with schema
    t = performance.now()
    db = drizzle(sqlite, { schema })
    logTiming('drizzle_init', t)

    log('info', 'Database connection established with Drizzle ORM')

    // Run migrations
    t = performance.now()
    const migrationResult = runMigrations(sqlite)
    logTiming('run_migrations', t)
    if (version) rememberAppVersion(version)
    stampActingUser(sqlite)

    // No secret stays in plain text, here or in the copies next to it; one
    // restored from another computer is forgotten (set up again)
    t = performance.now()
    await sealDatabaseSecrets(sqlite, { forgetUnreadable: true })
    await sealLegacyCopies(DATABASE_PATH, dbDir)
    logTiming('seal_secrets', t)

    return { db, migrationResult }
  } catch (error) {
    log('error', `Failed to initialize database: ${error}`)
    // Let go of the file, or a restore can't put the previous one back
    // (Windows locks an open database).
    closeDatabase()
    throw error
  }
}

/**
 * Opens the app database, already set up by the server's initializeDatabase,
 * from a helper process (service/heavy-work): its own connection, no backup and no migrations.
 */
export function connectDatabase(): void {
  sqlite = new Database(DATABASE_PATH)
  applyPragmas(sqlite)
  applyWorkerPragmas(sqlite)
  stampActingUser(sqlite)
  db = drizzle(sqlite, { schema })
}

/**
 * Returns the active Drizzle database instance
 * Throws if database is not initialized
 */
export function getDatabase(): BunSQLiteDatabase<typeof schema> {
  if (!db) {
    throw new Error(
      'Database not initialized. Call initializeDatabase() first.',
    )
  }
  return db
}

/** Whether there is a database now: none while another one takes its place. */
export function isDatabaseOpen(): boolean {
  return sqlite !== null
}

/**
 * Returns the raw SQLite database connection
 * Used for FTS operations that cannot be expressed via Drizzle
 * Throws if database is not initialized
 */
export function getRawDatabase(): Database {
  if (!sqlite) {
    throw new Error(
      'Database not initialized. Call initializeDatabase() first.',
    )
  }
  return sqlite
}

/**
 * Closes the database connection.
 * `close(true)` throws instead of leaving the connection open while prepared
 * statements are still alive: Windows keeps an open file locked, so anything
 * replacing app.db afterwards (a restore) would fail.
 */
export function closeDatabase(): void {
  if (sqlite) {
    log('info', 'Closing database connection')
    sqlite.close(true)
    sqlite = null
    db = null
  }
}
