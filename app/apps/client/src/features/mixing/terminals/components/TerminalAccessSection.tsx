import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { usePermissions } from '~/provider/permissions-provider'
import { OtherDevicesRow } from './OtherDevicesRow'
import { TERMINAL_VIEW_PERMISSIONS } from '../constants'
import { useTerminals } from '../hooks/useTerminals'

/**
 * Settings › Mixing › AI agents › Terminals: whether other devices reach the
 * terminals of Mixing › Agents. For who may see them; from a device that is
 * kept out (403) it says why.
 */
export function TerminalAccessSection() {
  const { t } = useTranslation('mixing')
  const { hasAnyPermission } = usePermissions()
  const canWatch = hasAnyPermission(TERMINAL_VIEW_PERMISSIONS)
  const { data, isError } = useTerminals(canWatch)
  if (!data && !isError) return null
  return (
    <SettingsSection
      title={t('terminals.sessions')}
      testId="mixing-settings-terminals"
    >
      {data ? (
        <OtherDevicesRow
          on={data.otherDevices}
          canChange={data.canChangeSettings}
        />
      ) : (
        <p className="text-sm text-fg-hint">
          {t('terminals.otherDevices.off')}
        </p>
      )}
    </SettingsSection>
  )
}
