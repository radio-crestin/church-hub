import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { ReceiveSongsSettings } from '~/features/song-sources'

/**
 * Settings › Songs › Get songs: songs from other churches. The church PC's
 * job, so the registry keeps it out of the web app.
 */
export function GetSongsSettingsPage() {
  const { t } = useTranslation('songs')

  return (
    <SettingsSubpage
      title={t('settingsGroups.receive.title')}
      description={t('settingsGroups.receive.description')}
      testId="songs-settings-get-songs"
    >
      <ReceiveSongsSettings />
    </SettingsSubpage>
  )
}
