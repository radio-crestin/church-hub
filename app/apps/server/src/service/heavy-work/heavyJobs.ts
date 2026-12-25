/**
 * Every heavy job, each in its feature's folder. A helper process loads only
 * the one it runs (helper/runAsHelper.ts).
 */
export const HEAVY_JOBS = {
  /** One heavy part of a backup or a restore. */
  backup: () =>
    import('../backup/worker/backupJob').then((job) => job.backupJob),
  /** Adds the songs of a request to the library. */
  'songs-import': () =>
    import('../songs/import/importSongsJob').then((job) => job.importSongsJob),
  /** Parses a Bible and adds it to the library. */
  'bible-import': () =>
    import('../bible/import/importBibleJob').then((job) => job.importBibleJob),
  /** Reads the slides of an old PowerPoint file. */
  'ppt-convert': () =>
    import('../conversion/pptConvertJob').then((job) => job.pptConvertJob),
  /** Replaces parts of the library with another database's. */
  'database-import': () =>
    import('../database/selective-import/databaseImportJob').then(
      (job) => job.databaseImportJob,
    ),
  /** Puts the app's defaults back. */
  'factory-reset': () =>
    import('../database/factory-reset/factoryResetJob').then(
      (job) => job.factoryResetJob,
    ),
  /** Checks the song sources and syncs their songs. */
  'song-updates': () =>
    import('../song-sources/updates/songUpdatesJob').then(
      (job) => job.songUpdatesJob,
    ),
  /** Writes the search indexes again. */
  'search-index': () =>
    import('../search-index/searchIndexJob').then((job) => job.searchIndexJob),
}
