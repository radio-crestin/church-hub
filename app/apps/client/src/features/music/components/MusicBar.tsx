import { MusicBarPlayer } from './MusicBarPlayer'
import { useCanUseMusic } from '../hooks'

/** The music playing on the church computer, at the bottom of every page. */
export function MusicBar() {
  return useCanUseMusic() ? <MusicBarPlayer /> : null
}
