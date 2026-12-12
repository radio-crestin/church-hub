import { createFileRoute } from '@tanstack/react-router'

import { HlsSettingsPage } from '~/features/livestream/hls'

export const Route = createFileRoute('/settings/livestream/hls')({
  component: HlsSettingsPage,
})
