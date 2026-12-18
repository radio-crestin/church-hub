import { createFileRoute, Outlet } from '@tanstack/react-router'

import { SettingsLeafGuard } from '~/features/settings'

export const Route = createFileRoute('/settings/mixing')({
  component: MixingSettings,
})

/** Mixing settings and every page under them, guarded as one. */
function MixingSettings() {
  return (
    <SettingsLeafGuard itemId="mixing">
      <Outlet />
    </SettingsLeafGuard>
  )
}
