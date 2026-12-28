import { useTranslation } from 'react-i18next'

import { SourceRow } from './SourceRow'
import { WatchPageRow } from '../../hls'
import { YouTubeRow } from '../youtube-video/YouTubeRow'

/**
 * Where the livestream goes, one thin row each: YouTube, its watch page (with
 * the HLS link) and its source. The rows are always there and never change
 * their height, so nothing on the page moves whatever the livestream does.
 */
export function StreamPanel() {
  const { t } = useTranslation('livestream')
  return (
    <section
      aria-label={t('title')}
      data-testid="stream-panel"
      className="@container min-w-0 rounded-xl border border-line bg-panel @2xl:flex-1"
    >
      <YouTubeRow />
      <WatchPageRow />
      <SourceRow />
    </section>
  )
}
