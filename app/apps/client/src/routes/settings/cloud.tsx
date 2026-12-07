import { createFileRoute } from '@tanstack/react-router'

import { ChurchHubCloudPage } from '~/features/church-hub-cloud'
import { SettingsLeafGuard } from '~/features/settings'

export const Route = createFileRoute('/settings/cloud')({
  component: CloudSettings,
})

/** Church Hub Cloud, set up only on the computer running Church Hub. */
function CloudSettings() {
  return (
    <SettingsLeafGuard itemId="cloud">
      <ChurchHubCloudPage />
    </SettingsLeafGuard>
  )
}
