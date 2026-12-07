import { useTranslation } from 'react-i18next'

import { SettingsOverview } from '~/features/settings'

/** Settings › Bible: its pages, each with its state. */
export function BibleSettingsOverview() {
  const { t } = useTranslation('bible')

  return (
    <SettingsOverview
      itemId="bible"
      description={t('settingsPages.overview.description')}
    />
  )
}
