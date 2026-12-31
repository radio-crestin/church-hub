/** One time a song went on the screens. */
export interface SongShown {
  id: number
  /** Null once the song is no longer in the library. */
  songId: number | null
  title: string
  /** Epoch milliseconds. */
  shownAt: number
}

export interface SongsShownPage {
  /** Newest first. */
  items: SongShown[]
  /** How many match the search, on every page. */
  total: number
  /** Asks for the page after this one; null on the last. */
  next: string | null
}
