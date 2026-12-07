import { useTranslation } from 'react-i18next'

import { isLocalhost } from '~/config'
import { SettingsSection, SettingsSubpage } from '~/features/settings'
import { SystemTokenManager } from '~/features/system-token'
import { ApiDocsLink } from './ApiDocsLink'

/** Settings › Developer › API: how other apps talk to Church Hub. */
export function ApiSettingsPage() {
  const { t } = useTranslation('settings')

  return (
    <SettingsSubpage
      title={t('developerPages.api.title')}
      description={t('developerPages.api.description')}
      testId="developer-settings-api"
    >
      <SettingsSection>
        <ApiDocsLink />
      </SettingsSection>
      {isLocalhost() && (
        <SettingsSection>
          <SystemTokenManager />
        </SettingsSection>
      )}
    </SettingsSubpage>
  )
}
