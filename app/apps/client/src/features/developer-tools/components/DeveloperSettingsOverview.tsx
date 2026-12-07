import { useTranslation } from 'react-i18next'

import { SettingsOverview } from '~/features/settings'

/** Settings › Developer: its pages. */
export function DeveloperSettingsOverview() {
  const { t } = useTranslation('settings')

  return (
    <SettingsOverview
      itemId="developer"
      description={t('developerPages.overview.description')}
    />
  )
}
