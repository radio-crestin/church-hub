import { useTranslation } from 'react-i18next'

import { AISearchSettings } from '~/features/ai-search'
import { SettingsSubpage } from '~/features/settings'

/** Settings › Bible › Search: AI search for verses. */
export function BibleSearchSettingsPage() {
  const { t } = useTranslation('bible')

  return (
    <SettingsSubpage
      title={t('settingsPages.search.title')}
      description={t('settingsPages.search.description')}
      testId="bible-settings-search"
    >
      <AISearchSettings configKey="bible_ai_search_config" />
    </SettingsSubpage>
  )
}
