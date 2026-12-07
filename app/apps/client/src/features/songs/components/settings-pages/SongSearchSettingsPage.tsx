import { useTranslation } from 'react-i18next'

import { AISearchSettings } from '~/features/ai-search'
import { SynonymManager } from '~/features/search'
import { SettingsSection, SettingsSubpage } from '~/features/settings'

/** Settings › Songs › Search: synonyms and AI search. */
export function SongSearchSettingsPage() {
  const { t } = useTranslation('songs')

  return (
    <SettingsSubpage
      title={t('settingsGroups.search.title')}
      description={t('settingsGroups.search.description')}
      testId="songs-settings-song-search"
    >
      <SettingsSection>
        <SynonymManager />
      </SettingsSection>
      <AISearchSettings configKey="songs_ai_search_config" />
    </SettingsSubpage>
  )
}
