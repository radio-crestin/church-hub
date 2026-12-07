import { useTranslation } from 'react-i18next'

import { SettingsSection, SettingsSubpage } from '~/features/settings'
import { ImportExportManager } from '~/features/song-export'
import { CategoryManager } from '../CategoryManager'
import { SongEditorLayoutSetting } from '../SongEditorLayoutSetting'
import { TagManager } from '../TagManager'

/** Settings › Songs › Your songs: how they are edited, sorted, imported, exported. */
export function YourSongsSettingsPage() {
  const { t } = useTranslation('songs')

  return (
    <SettingsSubpage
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
    </SettingsSubpage>
  )
}
