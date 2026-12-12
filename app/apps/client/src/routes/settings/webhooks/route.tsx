import { createFileRoute, Outlet } from '@tanstack/react-router'

import { SettingsLeafGuard } from '~/features/settings'

export const Route = createFileRoute('/settings/webhooks')({
  component: WebhooksSettings,
})

/** Webhooks and each webhook's page, guarded as one. */
function WebhooksSettings() {
  return (
    <SettingsLeafGuard itemId="webhooks">
      <Outlet />
    </SettingsLeafGuard>
  )
}
