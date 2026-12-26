/** The id of cantaricrestine.ro's songs among the app's song sources (built-in/cantari-crestine.json). */
export const SITE_SOURCE_ID = 'cantari-crestine'

/** Whether a song file is one of cantaricrestine.ro's: its index or one of its shards. */
export function isSiteSongFile(name: string): boolean {
  return name.startsWith(SITE_SOURCE_ID)
}
