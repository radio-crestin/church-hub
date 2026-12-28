import { LiveHlsPlayer } from './LiveHlsPlayer'
import { NextHlsPlayer } from './NextHlsPlayer'
import type { PlayerProps } from '../../components/stream-panel/PlayerView'
import { useLiveUpload } from '../hooks/useLiveUpload'

/**
 * The livestream on the church's own watch page: the running one's, or what is
 * missing for the next one to have it.
 */
export function HlsPlayer(props: PlayerProps) {
  const upload = useLiveUpload()
  return upload ? (
    <LiveHlsPlayer {...props} upload={upload} />
  ) : (
    <NextHlsPlayer {...props} />
  )
}
