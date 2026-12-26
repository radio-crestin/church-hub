import { createFileRoute } from '@tanstack/react-router'

import { StageSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/stage')({
  component: StageSettingsPage,
})
