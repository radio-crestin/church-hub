import { createFileRoute, Outlet } from '@tanstack/react-router'

import { useMixingSubscription } from '~/features/mixing/hooks/useMixingSubscription'
import { SettingsLeafGuard } from '~/features/settings'

export const Route = createFileRoute('/settings/mixing')({
  component: MixingSettings,
})

/**
 * Mixing settings and every page under them, guarded as one, and kept in step
 * with the console as Mixing itself is.
 */
function MixingSettings() {
  useMixingSubscription()
  return (
    <SettingsLeafGuard itemId="mixing">
      <Outlet />
    </SettingsLeafGuard>
  )
}
