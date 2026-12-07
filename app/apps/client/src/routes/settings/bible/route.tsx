import { createFileRoute, Outlet } from '@tanstack/react-router'

import { SettingsLeafGuard } from '~/features/settings'

export const Route = createFileRoute('/settings/bible')({
  component: BibleSettings,
})

/** Bible settings and every page under them, guarded as one. */
function BibleSettings() {
  return (
    <SettingsLeafGuard itemId="bible">
      <Outlet />
    </SettingsLeafGuard>
  )
}
