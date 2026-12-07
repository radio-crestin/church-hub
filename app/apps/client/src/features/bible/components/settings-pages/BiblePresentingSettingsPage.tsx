import { useTranslation } from 'react-i18next'

import { SettingsSection, SettingsSubpage } from '~/features/settings'
import { AutoPresentSettings } from '../AutoPresentSettings'
import { ReadingSpeedSettings } from '../ReadingSpeedSettings'

/** Settings › Bible › Presenting: how verses go on the screen. */
export function BiblePresentingSettingsPage() {
  const { t } = useTranslation('bible')

  return (
    <SettingsSubpage
      title={t('settingsPages.presenting.title')}
      description={t('settingsPages.presenting.description')}
      testId="bible-settings-presenting"
    >
      <SettingsSection>
        <AutoPresentSettings />
      </SettingsSection>
      <SettingsSection>
        <ReadingSpeedSettings />
      </SettingsSection>
    </SettingsSubpage>
  )
}
