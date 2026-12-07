import { useTranslation } from 'react-i18next'

import { AISearchSettings } from '~/features/ai-search'
import { SynonymManager } from '~/features/search'
import { SettingsGroup } from '~/features/settings/components/SettingsGroup'
import { SettingsSection } from '~/features/settings/components/SettingsSection'

/** How the song search finds songs: synonyms and AI search. */
export function SongSearchGroup() {
  const { t } = useTranslation('songs')

  return (
    <SettingsGroup
      id="song-search"
      title={t('settingsGroups.search.title')}
      description={t('settingsGroups.search.description')}
      testId="songs-settings-song-search"
    >
      <SettingsSection>
        <SynonymManager />
      </SettingsSection>
      <AISearchSettings configKey="songs_ai_search_config" />
    </SettingsGroup>
  )
}
