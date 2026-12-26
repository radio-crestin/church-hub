import { createFileRoute } from '@tanstack/react-router'

import { MusicSettings } from '~/features/music/components/MusicSettings'
import { SettingsLeafGuard } from '~/features/settings'

export const Route = createFileRoute('/settings/music')({
  component: MusicSettingsPage,
})

function MusicSettingsPage() {
  return (
    <SettingsLeafGuard itemId="music">
      <MusicSettings />
    </SettingsLeafGuard>
  )
}
