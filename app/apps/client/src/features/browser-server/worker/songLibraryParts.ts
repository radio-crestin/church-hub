/**
 * The Church Hub song library's two parts in the browser server
 * (songLibraryBuild.ts), so a guest's or the demo's app opens before the
 * whole library is in: the songs its first screens show, seeded as it
 * starts (the server's own `default-songs.json` fixture, as seedSongs reads
 * it), and every other song, one per line by title, streamed in after
 * (fillSongLibrary.ts).
 */
export const FIRST_SONGS = 'default-songs.json'
export const LATER_SONGS = 'default-songs.later.ndjson'
