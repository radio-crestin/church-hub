/** A livestream's video as the hub lists it (churchhub-backend/src/churchVideos/types.ts). */
export interface HubVideo {
  id: string
  title: string
  /** Epoch ms. */
  startedAt: number
  /** Null while the livestream runs. */
  endedAt: number | null
  /** The HLS master playlist in the church's own storage. */
  hlsUrl: string
  posterUrl: string | null
}

/** The church asked Church Hub for storage. */
export interface StorageRequest {
  contact: string
  note: string
  requestedAt: number
  requestedBy: string | null
  /** When Church Hub marked it done; null while it waits. */
  doneAt: number | null
}

/** What the hub answers to the church about its videos. */
export interface HubVideos {
  /** Newest first, a few at once. */
  videos: Omit<HubVideo, 'hlsUrl'>[]
  /** Older ones follow. */
  hasOlder: boolean
  page: { token: string; createdAt: number } | null
  storageRequest: StorageRequest | null
}

/** A video for the Videos page: where to watch it and what to embed. */
export type ChurchVideo = HubVideos['videos'][number] & {
  watchUrl: string
  embedUrl: string
}

/** The church's videos as its own pages show them. */
export interface ChurchVideos {
  videos: ChurchVideo[]
  /** Older ones follow: asked for with the last one's `startedAt`. */
  hasOlder: boolean
  /** The secret page's link; null while it is off. */
  page: { url: string; createdAt: number } | null
  storageRequest: StorageRequest | null
}
