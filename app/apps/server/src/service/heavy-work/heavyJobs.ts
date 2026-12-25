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
  /** Deletes songs from the library: a category's, or those chosen. */
  'songs-delete': () =>
    import('../songs/delete/deleteSongsJob').then((job) => job.deleteSongsJob),
  /** Parses a Bible and adds it to the library. */
  'bible-import': () =>
    import('../bible/import/importBibleJob').then((job) => job.importBibleJob),
  /** Deletes a Bible. */
  'bible-delete': () =>
    import('../bible/delete/deleteTranslationJob').then(
      (job) => job.deleteTranslationJob,
    ),
  /** Reads the slides of an old PowerPoint file. */
  'ppt-convert': () =>
    import('../conversion/pptConvertJob').then((job) => job.pptConvertJob),
  /** Copies the database's journal into its file. */
  'database-checkpoint': () =>
    import('../../db/checkpoint/checkpointJob').then(
      (job) => job.checkpointJob,
    ),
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
  /** Finds the songs of a list the library has already. */
  'songs-exact-match': () =>
    import('../songs/exactMatchJob').then((job) => job.exactMatchJob),
  /** Reads the songs of an export, with their slides. */
  'songs-export': () =>
    import('../songs/export/exportSongsJob').then((job) => job.exportSongsJob),
  /** Builds the songs a church publishes, shares or exports as files. */
  'song-files': () =>
    import('../song-sources/files/songFilesJob').then(
      (job) => job.songFilesJob,
    ),
  /** A large exchange with the church's cloud library. */
  'cloud-sync-round': () =>
    import('../sync/cloud/round/cloudSyncRoundJob').then(
      (job) => job.cloudSyncRoundJob,
    ),
  /** A sync with the library file on Google Drive. */
  'drive-sync': () =>
    import('../sync/drive/driveSyncJob').then((job) => job.driveSyncJob),
  /** Renders a MIDI file to audio, or finds its verses' times. */
  midi: () => import('../midi-audio/midiJob').then((job) => job.midiJob),
  /** Finds the songs the music library's files seem to play. */
  'song-suggestions': () =>
    import('../song-music/suggest/findSongSuggestions').then(
      (job) => job.findSongSuggestions,
    ),
  /** Reads a recording's tracks: levels, waveforms, pictures of its sound. */
  'mixer-analysis': () =>
    import('../mixing/recordings/analysis/analysisJob').then(
      (job) => job.analysisJob,
    ),
  /** Writes the search indexes again. */
  'search-index': () =>
    import('../search-index/searchIndexJob').then((job) => job.searchIndexJob),
}
