import { MusicNowPlayingControl } from './MusicNowPlayingControl'
import { useCanUseMusic } from '../hooks'

/**
 * The music playing on the church computer, in the page header of a screen
 * wider than a phone (a phone has the bar at the bottom), while a track is
 * loaded.
 */
export function MusicNowPlaying() {
  return useCanUseMusic() ? <MusicNowPlayingControl /> : null
}
