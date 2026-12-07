import { useTranslation } from 'react-i18next'

import { SettingsOverview } from '~/features/settings'

/** Settings › Songs: its pages, each with its state. */
export function SongsSettingsOverview() {
  const { t } = useTranslation('songs')

  return (
    <SettingsOverview
      itemId="songs"
      description={t('settingsPages.overview.description')}
    />
  )
}
