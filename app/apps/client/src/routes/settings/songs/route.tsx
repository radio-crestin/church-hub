import { createFileRoute, Outlet } from '@tanstack/react-router'

import { SettingsLeafGuard } from '~/features/settings'

export const Route = createFileRoute('/settings/songs')({
  component: SongsSettings,
})

/** Songs settings and every page under them, guarded as one. */
function SongsSettings() {
  return (
    <SettingsLeafGuard itemId="songs">
      <Outlet />
    </SettingsLeafGuard>
  )
}
