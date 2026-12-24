import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { OBSAccessSection } from './OBSAccessSection'
import { OBSCameraSyncSection } from './OBSCameraSyncSection'
import { OBSConnectionSection } from './OBSConnectionSection'
import { OBSSetupStepsSection } from './OBSSetupStepsSection'
import { OBSSoundSection } from './OBSSoundSection'

/** How Church Hub reaches OBS Studio. */
export function OBSSettingsPage() {
  const { t } = useTranslation('livestream')

  return (
    <SettingsSubpage title={t('obsSettings.title')} testId="obs-settings-page">
      <OBSConnectionSection />
      <OBSAccessSection />
      <OBSSetupStepsSection />
      <OBSSoundSection />
      <OBSCameraSyncSection />
    </SettingsSubpage>
  )
}
