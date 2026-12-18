import { useTranslation } from 'react-i18next'

import { SettingsOverview } from '~/features/settings'

/** Settings › Mixing: its pages, each with its state. */
export function MixingSettingsOverview() {
  const { t } = useTranslation('mixing')
  return (
    <SettingsOverview
      itemId="mixing"
      description={t('settingsPages.overview.description')}
    />
  )
}
