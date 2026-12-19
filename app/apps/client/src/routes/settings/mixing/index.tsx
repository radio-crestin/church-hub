import { createFileRoute } from '@tanstack/react-router'

import { MixingSettingsOverview } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/')({
  component: MixingSettingsOverview,
})
