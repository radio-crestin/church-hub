/** One livestream's video, live or afterwards. The hub keeps where it plays from, never its bytes. */
export interface ChurchVideo {
  id: string
  title: string
  /** Epoch ms. */
  startedAt: number
  /** Null while the livestream runs. */
  endedAt: number | null
  /** The HLS master playlist in the church's own storage. */
  hlsUrl: string
  /** A picture from it, next to it in that storage; null until there is one. */
  posterUrl: string | null
}

/** The church asked us for storage: who to answer, and whether we did. */
export interface StorageRequest {
  /** How to reach them: an email address or a phone number. */
  contact: string
  note: string
  requestedAt: number
  /** The user who asked; null: from the church PC with nobody signed in. */
  requestedBy: string | null
  /** When an admin marked it done; null while it waits. */
  doneAt: number | null
}

/** What the hub keeps of a church's videos, sealed (updateChurchVideos). */
export interface ChurchVideos {
  /** Newest first; each whole one is on its own (videoRecord). */
  videos: ListedVideo[]
  /** The secret page's link; null while it is off. Kept whole, so the church can copy it again. */
  page: { token: string; createdAt: number } | null
  storageRequest: StorageRequest | null
}

/** A video as anyone with its address gets it: never the church's id. */
export interface PublicVideo extends ChurchVideo {
  /** The church's name; null before it is named. */
  church: string | null
}

/** A video on the church's list and its secret page: its own watch address plays it. */
export type ListedVideo = Omit<ChurchVideo, 'hlsUrl'>

/** Some of a church's videos, newest first (videosBefore). */
export interface ListedVideos {
  videos: ListedVideo[]
  /** Older ones follow: asked for with the last one's `startedAt`. */
  hasOlder: boolean
}

/** What goes through the hub to the pages watching (streamVideo, streamVideoPage). */
export type VideoMessage =
  | { type: 'watched'; video: ChurchVideo }
  | { type: 'listed'; video: ListedVideo }
  | { type: 'removed'; id: string }
  /** The secret page's link changed: only pages opened with the token of this hash stay (null: none). */
  | { type: 'page-link'; opensWith: string | null }
