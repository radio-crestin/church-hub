/** Which device a version was made on (when known), and when (seconds). */
export interface VersionOrigin {
  device: string | null
  savedAt: number
}

/**
 * A version of a song or program that lost where two devices changed the
 * same part of it (joinEdits): the row as it is but for those parts, kept
 * with the row on every device until someone chooses.
 */
export interface OtherVersion extends VersionOrigin {
  id: string
  /** Where the version shown in its place comes from. */
  shown: VersionOrigin
  /** The row's own fields (a LibrarySong's or LibrarySchedule's). */
  fields: Record<string, unknown>
}

/** How many a row keeps, the newest first. */
export const MAX_OTHER_VERSIONS = 5
