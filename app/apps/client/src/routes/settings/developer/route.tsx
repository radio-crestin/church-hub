import { createFileRoute, Outlet } from '@tanstack/react-router'

import { SettingsLeafGuard } from '~/features/settings'

export const Route = createFileRoute('/settings/developer')({
  component: DeveloperSettings,
})

/** Developer settings and every page under them, guarded as one. */
function DeveloperSettings() {
  return (
    <SettingsLeafGuard itemId="developer">
      <Outlet />
    </SettingsLeafGuard>
  )
}
