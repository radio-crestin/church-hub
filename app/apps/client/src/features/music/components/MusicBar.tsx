import { useIsPhone } from '~/hooks/useIsPhone'
import { MusicBarPlayer } from './MusicBarPlayer'
import { useCanUseMusic } from '../hooks'

/**
 * The music playing on the church computer, at the bottom of a phone's
 * pages. A wider screen shows it in the page header (MusicNowPlaying).
 */
export function MusicBar() {
  const canUseMusic = useCanUseMusic()
  const isPhone = useIsPhone()
  return canUseMusic && isPhone ? <MusicBarPlayer /> : null
}
