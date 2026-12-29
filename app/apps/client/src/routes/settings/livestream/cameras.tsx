import { createFileRoute } from '@tanstack/react-router'

import { CamerasSettingsPage } from '~/features/livestream'

export const Route = createFileRoute('/settings/livestream/cameras')({
  component: CamerasSettingsPage,
})
