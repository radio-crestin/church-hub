import { createFileRoute } from '@tanstack/react-router'

import { SettingsLeafGuard } from '~/features/settings'
import { SharedLinksPage } from '~/features/shared-links'

export const Route = createFileRoute('/settings/shared-links')({
  component: SharedLinksSettings,
})

function SharedLinksSettings() {
  return (
    <SettingsLeafGuard itemId="shared-links">
      <SharedLinksPage />
    </SettingsLeafGuard>
  )
}
