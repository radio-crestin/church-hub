/**
 * What the church page shows: what anyone sees, without signing in, on
 * the church's page (`<web app>/<slug>`). Nothing by default.
 */
export interface PublicAccess {
  /** Songs anyone may read: every song (`categoryIds` null) or chosen categories; null: none. */
  songs: { categoryIds: number[] | null } | null
  /** Programs anyone may read, by id: their titles and items' titles. */
  programIds: number[]
}

export const NO_PUBLIC_ACCESS: PublicAccess = { songs: null, programIds: [] }

/** The page's state, for the Church page card in Settings › Users. */
export interface PublicPageStatus {
  access: PublicAccess
  /** The page's address; null until the church is named (Church Hub Cloud). */
  pageUrl: string | null
  /** Cloud sync is on: the page can be published. */
  connected: boolean
  /** The songs' share, while songs are public. */
  songCount: number | null
  lastPublishedAt: number | null
  lastError: string | null
}

/** A program as the page shows it. */
export interface PublicProgram {
  title: string
  date: string | null
  items: Array<{ title: string }>
}
