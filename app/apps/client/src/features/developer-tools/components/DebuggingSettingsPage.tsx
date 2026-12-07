import { useTranslation } from 'react-i18next'

import { isLocalhost } from '~/config'
import { OpenLogsFolder } from '~/features/logs'
import { SettingsSection, SettingsSubpage } from '~/features/settings'
import { DebugModeSetting } from './DebugModeSetting'

/** Settings › Developer › Debugging: what helps find the cause of a problem. */
export function DebuggingSettingsPage() {
  const { t } = useTranslation('settings')

  return (
    <SettingsSubpage
      title={t('developerPages.debugging.title')}
      description={t('developerPages.debugging.description')}
      testId="developer-settings-debugging"
    >
      <SettingsSection>
        <DebugModeSetting />
      </SettingsSection>
      {/* The logs folder opens in the host's file manager. */}
      {isLocalhost() && (
        <SettingsSection>
          <OpenLogsFolder />
        </SettingsSection>
      )}
    </SettingsSubpage>
  )
}
