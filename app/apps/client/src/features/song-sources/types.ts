/** Mirrors the server's `PublicationView`. */
export interface Publication {
  id: number
  categoryId: number
  categoryName: string
  shareUrl: string | null
  songCount: number
  lastSyncedAt: number | null
  lastError: string | null
  /** Being uploaded right now, in the background. */
  syncing: boolean
}

/** "Share my songs": mirrors the server's `LibraryShare`. */
export interface LibraryShare {
  id: number
  sourceId: string
  name: string
  publisher: string
  /** null: the whole library. */
  categoryIds: number[] | null
  /** Songs picked one by one, besides the categories. */
  songIds: number[]
  /** The picked songs still in the library, with their titles. */
  songs: Array<{ id: number; title: string }>
  listed: boolean
  /** The link others add as a song source; null until the first publish. */
  manifestUrl: string | null
  /** Its page on the web app, under the church's; null until the church is named. */
  pageUrl?: string | null
  songCount: number
  /** Unix ms. */
  lastSyncedAt: number | null
  lastError: string | null
  /** Being published right now, in the background. */
  syncing: boolean
}

export interface LibraryShareInput {
  name: string
  /** null: the whole library (songIds then unused). */
  categoryIds: number[] | null
  songIds: number[]
  listed: boolean
}

/** The shares, and whether cloud sync (which sharing goes through) is on. */
export interface LibraryShareState {
  shares: LibraryShare[]
  cloudSync: boolean
}
