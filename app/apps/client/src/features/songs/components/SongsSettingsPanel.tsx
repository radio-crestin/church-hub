import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import { AISearchSettings } from '~/features/ai-search'
import { SynonymManager } from '~/features/search'
import { SettingsGroup } from '~/features/settings/components/SettingsGroup'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { ImportExportManager } from '~/features/song-export'
import {
  ReceiveSongsSettings,
  ShareSongsSettings,
} from '~/features/song-sources'
import { CategoryManager } from './CategoryManager'
import { SongEditorLayoutSetting } from './SongEditorLayoutSetting'
import { TagManager } from './TagManager'

/**
 * Settings › Songs, in four groups a volunteer reads at a glance: the
 * church's own songs, getting songs from others (the church PC's job),
 * sharing them, and search. Keyboard shortcuts live in /settings/shortcuts.
 */
export function SongsSettingsPanel() {
  const { t } = useTranslation('songs')

  return (
    <div className="space-y-10">
      <SettingsGroup
        title={t('settingsGroups.yours.title')}
        description={t('settingsGroups.yours.description')}
        testId="songs-settings-yours"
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

      {!isWebApp && (
        <SettingsGroup
          title={t('settingsGroups.receive.title')}
          description={t('settingsGroups.receive.description')}
          testId="songs-settings-receive"
        >
          <ReceiveSongsSettings />
        </SettingsGroup>
      )}

      <SettingsGroup
        title={t('settingsGroups.share.title')}
        description={t('settingsGroups.share.description')}
        testId="songs-settings-share"
      >
        <ShareSongsSettings />
      </SettingsGroup>

      <SettingsGroup
        title={t('settingsGroups.search.title')}
        description={t('settingsGroups.search.description')}
        testId="songs-settings-search"
      >
        <SettingsSection>
          <SynonymManager />
        </SettingsSection>
        <AISearchSettings configKey="songs_ai_search_config" />
      </SettingsGroup>
    </div>
  )
}
