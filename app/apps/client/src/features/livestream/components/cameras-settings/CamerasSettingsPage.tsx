import { useTranslation } from 'react-i18next'

import { CamerasPlace } from '~/features/mixing/obs/components/CamerasPlace'
import { SettingsSubpage } from '~/features/settings'

/** Settings › Livestream › Cameras: every OBS camera's picture lined up with the mixer's sound. */
export function CamerasSettingsPage() {
  const { t } = useTranslation('livestream')
  return (
    <SettingsSubpage
      title={t('settingsPages.rail.cameras')}
      testId="cameras-settings-page"
    >
      <CamerasPlace />
    </SettingsSubpage>
  )
}
