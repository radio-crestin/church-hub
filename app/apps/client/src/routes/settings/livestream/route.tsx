import { createFileRoute, Outlet } from '@tanstack/react-router'

import { SettingsLeafGuard } from '~/features/settings'

export const Route = createFileRoute('/settings/livestream')({
  component: LivestreamSettings,
})

/** Live Stream settings and every page under them, guarded as one. */
function LivestreamSettings() {
  return (
    <SettingsLeafGuard itemId="livestream">
      <Outlet />
    </SettingsLeafGuard>
  )
}
