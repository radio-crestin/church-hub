import { getRawDatabase } from './connection'

/**
 * Lets go of the pages the start read and wrote. On a first start (the
 * schema, the Bibles, the migrations) they fill the whole 64 MB page cache,
 * and SQLite would keep them for as long as the app runs, though nothing
 * reads most of them again: about 80 MB of the server. What the app reads
 * from here on is cached as before.
 */
export function releaseStartupCache(): void {
  getRawDatabase().run('PRAGMA shrink_memory')
}
