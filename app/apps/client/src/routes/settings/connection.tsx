import { createFileRoute } from '@tanstack/react-router'

import { isPhoneDemo } from '~/config'
import { ApiUrlSettings } from '~/features/api-url-config'
import { PhoneDemoSettings } from '~/features/phone-start'
import { SettingsLeafGuard, SettingsSection } from '~/features/settings'

export const Route = createFileRoute('/settings/connection')({
  component: ConnectionSettings,
})

function ConnectionSettings() {
  return (
    <SettingsLeafGuard itemId="connection">
      <SettingsSection>
        {isPhoneDemo() ? <PhoneDemoSettings /> : <ApiUrlSettings />}
      </SettingsSection>
    </SettingsLeafGuard>
  )
}
