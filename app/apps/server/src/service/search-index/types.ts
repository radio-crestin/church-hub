/** Which search indexes to write again: whole, or a Bible just added. */
export interface SearchIndexTask {
  songs?: boolean
  /** The songs themselves changed too, not only their index. */
  songsChanged?: boolean
  schedules?: boolean
  bible?: boolean
  translationId?: number
}
