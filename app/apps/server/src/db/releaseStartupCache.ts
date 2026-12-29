import { getRawDatabase } from './connection'

/**
 * Lets go of the pages the start read and wrote. Loading the search
 * vocabularies (and, on a first start, the Bibles and the songs) fills the
 * whole 64 MB page cache, and SQLite would keep it for as long as the app
 * runs, though nothing reads most of it again: about 75 MB of the server.
 * What the app reads from here on is cached as before; the first song search
 * takes about 80 ms instead of 74, the first Bible chapter 1.6 instead of 1.2.
 */
export function releaseStartupCache(): void {
  getRawDatabase().run('PRAGMA shrink_memory')
}
