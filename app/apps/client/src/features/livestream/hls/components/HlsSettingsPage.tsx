import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { HlsLastStreamSection } from './HlsLastStreamSection'
import { HlsStorageSection } from './HlsStorageSection'

/** Settings › Live Stream › HLS & S3: each stream's copy in a bucket. */
export function HlsSettingsPage() {
  const { t } = useTranslation('livestream')

  return (
    <SettingsSubpage
      title={t('hls.title')}
      description={t('hls.subtitle')}
      testId="hls-settings-page"
    >
      <HlsStorageSection />
      <HlsLastStreamSection />
    </SettingsSubpage>
  )
}
