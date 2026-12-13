import { createFileRoute } from '@tanstack/react-router'

import { phoneServerMode } from '~/config'
import { ApiUrlSettings } from '~/features/api-url-config'
import { PhoneModeSettings } from '~/features/phone-start'
import { SettingsLeafGuard, SettingsSection } from '~/features/settings'

export const Route = createFileRoute('/settings/connection')({
  component: ConnectionSettings,
})

function ConnectionSettings() {
  const phoneMode = phoneServerMode()
  return (
    <SettingsLeafGuard itemId="connection">
      <SettingsSection>
        {phoneMode ? (
          <PhoneModeSettings mode={phoneMode} />
        ) : (
          <ApiUrlSettings />
        )}
      </SettingsSection>
    </SettingsLeafGuard>
  )
}
