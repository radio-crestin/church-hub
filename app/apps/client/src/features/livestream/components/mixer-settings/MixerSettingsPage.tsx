import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { MixerChannelsSection } from './MixerChannelsSection'
import { MixerConnectionSection } from './MixerConnectionSection'

/** The audio mixer Church Hub mutes and unmutes with the scenes. */
export function MixerSettingsPage() {
  const { t } = useTranslation('livestream')

  return (
    <SettingsSubpage
      title={t('mixerSettings.title')}
      description={t('mixerSettings.subtitle')}
      testId="mixer-settings-page"
    >
      <MixerConnectionSection />
      <MixerChannelsSection />
    </SettingsSubpage>
  )
}
