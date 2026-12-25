/** Which search indexes to write again: whole, or a Bible just added. */
export interface SearchIndexTask {
  songs?: boolean
  schedules?: boolean
  bible?: boolean
  translationId?: number
}
