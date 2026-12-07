import { useTranslation } from 'react-i18next'

import { SettingsGroup } from '~/features/settings/components/SettingsGroup'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { ImportExportManager } from '~/features/song-export'
import { CategoryManager } from '../CategoryManager'
import { SongEditorLayoutSetting } from '../SongEditorLayoutSetting'
import { TagManager } from '../TagManager'

/** The church's own songs: how they are edited, sorted, imported, exported. */
export function YourSongsGroup() {
  const { t } = useTranslation('songs')

  return (
    <SettingsGroup
      id="your-songs"
      title={t('settingsGroups.yours.title')}
      description={t('settingsGroups.yours.description')}
      testId="songs-settings-your-songs"
    >
      <SettingsSection>
        <SongEditorLayoutSetting />
      </SettingsSection>
      <SettingsSection>
        <CategoryManager />
      </SettingsSection>
      <SettingsSection>
        <TagManager />
      </SettingsSection>
      <SettingsSection>
        <ImportExportManager />
      </SettingsSection>
    </SettingsGroup>
  )
}
