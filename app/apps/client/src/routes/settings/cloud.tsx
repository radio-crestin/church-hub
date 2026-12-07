import { createFileRoute } from '@tanstack/react-router'

import { CloudSettingsPage } from '~/features/church-hub-cloud'
import { SettingsLeafGuard } from '~/features/settings'

export const Route = createFileRoute('/settings/cloud')({
  component: CloudSettings,
})

/** Church Hub Cloud: set up on the computer running Church Hub, detailed there and on the web app. */
function CloudSettings() {
  return (
    <SettingsLeafGuard itemId="cloud">
      <CloudSettingsPage />
    </SettingsLeafGuard>
  )
}
