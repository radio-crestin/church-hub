import { useTranslation } from 'react-i18next'

import { SettingsGroup } from '~/features/settings/components/SettingsGroup'
import { ShareSongsSettings } from '~/features/song-sources'

/** Every way the church gives its songs to others. */
export function ShareSongsGroup() {
  const { t } = useTranslation('songs')

  return (
    <SettingsGroup
      id="share-songs"
      title={t('settingsGroups.share.title')}
      description={t('settingsGroups.share.description')}
      testId="songs-settings-share-songs"
    >
      <ShareSongsSettings />
    </SettingsGroup>
  )
}
