import { createFileRoute } from '@tanstack/react-router'

import { HearingSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/hearing')({
  component: HearingSettingsPage,
})
