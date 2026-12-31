/** Drive appDataFolder alias (same private folder the backups live in). */
export const APP_DATA_FOLDER = 'appDataFolder'

/**
 * Name of the single shared library file in the user's Drive appDataFolder.
 * Every device merges into and re-uploads this same file.
 */
export const LIBRARY_FILE_NAME = 'church-hub-sync-library-v1.json.gz'

export const LIBRARY_MIME_TYPE = 'application/gzip'

/**
 * The sync format this version writes and reads (docs/sync-format.md): one
 * number for the church's cloud and the Drive file, raised only for a change
 * older versions can't live with, when the user decides so. 2: keeps the
 * fields it doesn't know (v0.1.129); before it, no format was named: 1.
 */
export const SYNC_FORMAT = 2

/** Tombstones older than this are pruned from both the DB and the file. */
export const TOMBSTONE_RETENTION_DAYS = 90

/** Cap on rows kept in the sync_updates feed (older seen rows are pruned). */
export const MAX_SYNC_UPDATES = 200

/**
 * Slides a synced song may have (the largest real one has ~50): a song
 * over it is left out of an apply, logged, instead of being written.
 */
export const MAX_SLIDES_PER_SONG = 1000
