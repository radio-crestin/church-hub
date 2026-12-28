import { useTranslation } from 'react-i18next'

import { usePersistedChoice } from '~/hooks/usePersistedChoice'
import { PLAYERS, PlayerSwitch } from './PlayerSwitch'
import { StreamProblem } from './StreamProblem'
import { HlsPlayer } from '../../hls'
import { YouTubePlayer } from '../youtube-video/YouTubePlayer'

/**
 * What to share of the livestream, for the player chosen on its switch:
 * YouTube or the church's own watch page. It says how that one does and has
 * the message with its link. Its size never changes, so nothing on the page
 * moves whatever the livestream does.
 */
export function StreamPanel() {
  const { t } = useTranslation('livestream')
  const [player, setPlayer] = usePersistedChoice(
    'livestream-player',
    PLAYERS,
    'youtube',
  )
  const Player = player === 'hls' ? HlsPlayer : YouTubePlayer

  return (
    <section
      aria-label={t('title')}
      data-testid="stream-panel"
      className="@container min-w-0 rounded-xl border border-line bg-panel @2xl:flex-1"
    >
      <Player
        playerSwitch={<PlayerSwitch value={player} onChange={setPlayer} />}
        problem={<StreamProblem />}
      />
    </section>
  )
}
