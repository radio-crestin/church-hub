import { createFileRoute } from '@tanstack/react-router'

import { ScenesSettingsPage } from '~/features/livestream'

export const Route = createFileRoute('/settings/livestream/scenes/')({
  component: ScenesSettingsPage,
})
