import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import { SettingsGroup } from '~/features/settings/components/SettingsGroup'
import { ReceiveSongsSettings } from '~/features/song-sources'

/** Songs from other churches; the church PC's job, so not in the web app. */
export function GetSongsGroup() {
  const { t } = useTranslation('songs')
  if (isWebApp) return null

  return (
    <SettingsGroup
      id="get-songs"
      title={t('settingsGroups.receive.title')}
      description={t('settingsGroups.receive.description')}
      testId="songs-settings-get-songs"
    >
      <ReceiveSongsSettings />
    </SettingsGroup>
  )
}
