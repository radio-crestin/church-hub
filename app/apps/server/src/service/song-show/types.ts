import type { LinkedSong } from '../song-music/types'

/**
 * The player's song on the screens, its slides following the music. It stays
 * on for the tracks that come next, until a person stops it or puts something
 * else up.
 */
export interface SongShowState {
  showing: boolean
  /** The song on the screens; null between songs (a track without one). */
  song: LinkedSong | null
  slideIndex: number
  slideCount: number
  /** A person changed the slide: it stays, while the music goes on. */
  byHand: boolean
}
