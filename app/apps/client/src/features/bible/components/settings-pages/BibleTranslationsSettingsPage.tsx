import { useTranslation } from 'react-i18next'

import { SettingsSection, SettingsSubpage } from '~/features/settings'
import { BibleImportSection } from './BibleImportSection'
import { BibleDownloadSection } from '../BibleDownloadSection'
import { BibleTranslationsManager } from '../BibleTranslationsManager'

/** Settings › Bible › Translations: the ones shown, and how to add more. */
export function BibleTranslationsSettingsPage() {
  const { t } = useTranslation('bible')

  return (
    <SettingsSubpage
      title={t('settingsPages.translations.title')}
      description={t('settingsPages.translations.description')}
      testId="bible-settings-translations"
    >
      <SettingsSection>
        <BibleTranslationsManager />
      </SettingsSection>
      <SettingsSection>
        <BibleDownloadSection />
      </SettingsSection>
      <BibleImportSection />
    </SettingsSubpage>
  )
}
