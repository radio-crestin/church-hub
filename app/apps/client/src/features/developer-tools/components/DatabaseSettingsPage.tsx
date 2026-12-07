import { useTranslation } from 'react-i18next'

import {
  DatabaseManager,
  FactoryReset,
  SearchIndexRebuild,
} from '~/features/database-management'
import { SecretStoreResetNotice } from '~/features/secret-store'
import { SettingsSection, SettingsSubpage } from '~/features/settings'

/**
 * Settings › Developer › Database: the database on the computer running
 * Church Hub, so the registry shows it only there.
 */
export function DatabaseSettingsPage() {
  const { t } = useTranslation('settings')

  return (
    <SettingsSubpage
      title={t('developerPages.database.title')}
      description={t('developerPages.database.description')}
      testId="developer-settings-database"
    >
      {/* After importing a database from another computer: what to set up again. */}
      <SecretStoreResetNotice />
      <SettingsSection>
        <SearchIndexRebuild />
      </SettingsSection>
      <SettingsSection>
        <DatabaseManager />
      </SettingsSection>
      <SettingsSection>
        <FactoryReset />
      </SettingsSection>
    </SettingsSubpage>
  )
}
