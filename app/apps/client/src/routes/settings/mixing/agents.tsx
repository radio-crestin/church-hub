import { createFileRoute } from '@tanstack/react-router'

import { AgentsSettingsPage } from '~/features/mixing'

export const Route = createFileRoute('/settings/mixing/agents')({
  component: AgentsSettingsPage,
})
