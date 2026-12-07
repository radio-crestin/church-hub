import { createFileRoute } from '@tanstack/react-router'

import { LivestreamSettingsOverview } from '~/features/livestream'

export const Route = createFileRoute('/settings/livestream/')({
  component: LivestreamSettingsOverview,
})
