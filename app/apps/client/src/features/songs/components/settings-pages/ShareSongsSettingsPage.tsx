import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { ShareSongsSettings } from '~/features/song-sources'

/** Settings › Songs › Share songs: every way the church gives its songs to others. */
export function ShareSongsSettingsPage() {
  const { t } = useTranslation('songs')

  return (
    <SettingsSubpage
      title={t('settingsGroups.share.title')}
      description={t('settingsGroups.share.description')}
      testId="songs-settings-share-songs"
    >
      <ShareSongsSettings />
    </SettingsSubpage>
  )
}
