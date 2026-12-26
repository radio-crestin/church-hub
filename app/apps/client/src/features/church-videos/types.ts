/** A livestream's video in a list (backend churchVideos/types.ts `ListedVideo`). */
export interface ListedVideo {
  id: string
  title: string
  /** Epoch ms. */
  startedAt: number
  /** Null while the livestream runs. */
  endedAt: number | null
  posterUrl: string | null
}

/** What anyone with its address gets of a video (backend `PublicVideo`). */
export interface PublicVideo extends ListedVideo {
  /** The HLS master playlist, in the church's own storage. */
  hlsUrl: string
  /** The church's name; null before it is named. */
  church: string | null
}
