import { createFileRoute } from '@tanstack/react-router'

import { LayoutSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/layout')({
  component: LayoutSettingsPage,
})
