import { fileURLToPath } from 'node:url'

/**
 * The part of app/packages/song-formats the backend builds the curated
 * library with (the admin panel's approve and merge). Its image is built
 * from churchhub-backend/ alone, so these files are copied into
 * src/vendor/song-formats/ by syncSongFormats.ts, never edited there; the
 * vendored-song-formats test fails when a copy drifts from its source.
 */
export const SONG_FORMATS_SOURCE = fileURLToPath(
  new URL('../../app/packages/song-formats/src/', import.meta.url)
)
export const SONG_FORMATS_VENDOR = fileURLToPath(
  new URL('../src/vendor/song-formats/', import.meta.url)
)
export const VENDORED_FILES = [
  'decodeHtmlEntities.ts',
  'parseOpenSongXml.ts',
  'sanitizeSongTitle.ts',
  'sourceSongTypes.ts',
  'stripFormattingTags.ts',
  'library/buildLibrary.ts',
  'library/byId.ts',
  'library/gzip.ts',
  'library/lyricsFingerprint.ts',
  'library/normalizeLyrics.ts',
  'library/packShard.ts',
  'library/readLibraryShard.ts',
  'library/sha256Hex.ts',
  'library/shardIndex.ts',
  'library/shardSongs.ts',
  'library/toManifest.ts',
  'library/toShardSong.ts',
  'library/types.ts',
  'library/upsertLibrarySong.ts',
]
